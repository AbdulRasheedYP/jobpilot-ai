import hashlib
import hmac
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient

from backend.app.core.config import settings
from backend.app.models.agent_event import AgentRun
from backend.app.models.enums import AgentRunStatus
from backend.app.models.job import Job, JobSource
from backend.app.models.job_match import JobMatch
from backend.app.models.user_profile import UserProfile


@pytest.mark.asyncio
async def test_billing_status_defaults_and_cv_quota_limit(
    async_client: AsyncClient, auth_headers: dict
):
    status_resp = await async_client.get("/api/v1/billing/status", headers=auth_headers)
    assert status_resp.status_code == 200
    status_data = status_resp.json()
    assert status_data["plan_tier"] == "free"
    assert status_data["cv_limit"] == 2
    assert status_data["daily_runs_limit"] == 1
    assert status_data["jobs_per_run_limit"] == 10
    assert status_data["razorpay_enabled"] is False

    # Upload 2 CVs cleanly within free limit
    with patch("backend.app.services.resume_service.extract_facts_with_llm", return_value={"extracted_skills": ["Python"], "status": "draft"}):
        r1 = await async_client.post(
            "/api/v1/resumes",
            headers=auth_headers,
            files={"file": ("cv1.txt", b"Python FastAPI developer resume", "text/plain")},
        )
        assert r1.status_code == 201
        r2 = await async_client.post(
            "/api/v1/resumes",
            headers=auth_headers,
            files={"file": ("cv2.txt", b"Backend engineer resume", "text/plain")},
        )
        assert r2.status_code == 201

        # 3rd CV exceeds Free limit -> 402 CV_LIMIT_REACHED
        r3 = await async_client.post(
            "/api/v1/resumes",
            headers=auth_headers,
            files={"file": ("cv3.txt", b"Third CV attempt", "text/plain")},
        )
        assert r3.status_code == 402
        assert r3.json()["detail"]["error"]["code"] == "CV_LIMIT_REACHED"


@pytest.mark.asyncio
async def test_daily_run_quota_ignores_failed_runs_and_uses_extra_credits(
    async_client: AsyncClient, auth_headers: dict, test_user: UserProfile, db_session
):
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Python Developer"],
            "target_countries": ["Remote"],
            "work_modes": ["remote", "onsite"],
            "experience_levels": ["fresher", "junior"],
            "posted_within_days": 7,
        },
    )

    # A FAILED run must NOT consume user's daily free run
    failed_run = AgentRun(
        id=uuid.uuid4(),
        user_profile_id=test_user.id,
        status=AgentRunStatus.FAILED,
        started_at=datetime.now(timezone.utc) - timedelta(hours=1),
    )
    db_session.add(failed_run)
    db_session.commit()

    with patch(
        "backend.app.services.agent_service.discover_and_ingest_concurrent",
        new=AsyncMock(return_value=(0, 0, 0, [])),
    ):
        first_run = await async_client.post(
            "/api/v1/agent/run",
            headers=auth_headers,
            json={"run_type": "FULL_CYCLE", "limit": 10},
        )
        assert first_run.status_code == 201

    # 2nd run within 24h on Free -> 402 DAILY_RUN_LIMIT_REACHED
    second_run = await async_client.post(
        "/api/v1/agent/run",
        headers=auth_headers,
        json={"run_type": "FULL_CYCLE", "limit": 10},
    )
    assert second_run.status_code == 402
    assert second_run.json()["detail"]["error"]["code"] == "DAILY_RUN_LIMIT_REACHED"

    # Giving user extra_run_credits unlocks immediate run without waiting 24h
    test_user.extra_run_credits = 1
    db_session.commit()

    with patch(
        "backend.app.services.agent_service.discover_and_ingest_concurrent",
        new=AsyncMock(return_value=(0, 0, 0, [])),
    ):
        credit_run = await async_client.post(
            "/api/v1/agent/run",
            headers=auth_headers,
            json={"run_type": "FULL_CYCLE", "limit": 25},
        )
        assert credit_run.status_code == 201

    db_session.refresh(test_user)
    assert test_user.extra_run_credits == 0


@pytest.mark.asyncio
async def test_per_run_caps_top_10_free_and_top_15_pro_with_cross_run_dedup(
    async_client: AsyncClient, auth_headers: dict, test_user: UserProfile, db_session
):
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import discover_and_ingest_concurrent, list_jobs
    from backend.app.services.preference_service import get_or_create_preferences
    from backend.app.services.matching_engine import batch_evaluate_jobs

    test_user.skills = ["Python", "FastAPI", "PostgreSQL"]
    db_session.commit()

    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Python Developer"],
            "target_countries": ["Remote"],
            "work_modes": ["remote", "onsite"],
            "experience_levels": ["fresher", "junior"],
            "min_match_score": 50,
            "posted_within_days": 7,
        },
    )
    pref = get_or_create_preferences(db_session, test_user.id)

    source = JobSource(
        id=uuid.uuid4(),
        name="JSearch Test",
        code="jsearch_cap_test",
        adapter_class="JSearchAdapter",
        is_enabled=True,
    )
    db_session.add(source)
    db_session.commit()

    def make_payload(idx: int, domain: str = "careers", extra_skills=None):
        url = f"https://{domain}{idx}.acmelabs.io/jobs/python-{idx}"
        return JobPayload(
            external_id=f"ext-{domain}-{idx}",
            company_name=f"Acme Labs {idx}",
            title=f"Python Developer Role {idx}",
            description="Python FastAPI backend engineering role.",
            location="Remote",
            is_remote=True,
            experience_level="junior",
            skills_required=extra_skills if extra_skills is not None else ["Python", "FastAPI"],
            application_url=url,
            canonical_url=url,
            posted_at=datetime.now(timezone.utc) - timedelta(days=1),
            raw_payload={},
        )

    # Run 1 (Free plan -> 18 candidates, must compare and persist ONLY Top 10)
    run1_batch = [
        make_payload(i, extra_skills=["Python"] if i < 8 else ["Python", "FastAPI", "PostgreSQL"])
        for i in range(18)
    ]

    mock_adapter = MagicMock()
    mock_adapter.fetch_jobs = AsyncMock(return_value=run1_batch)

    with patch("backend.app.services.job_service.get_source_adapter", return_value=mock_adapter):
        _, new_r1, _, touched_r1 = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[source],
            search_terms=["Python Developer"],
            locations=["Remote"],
            user=test_user,
            pref=pref,
            max_qualified_limit=10,
        )
    assert new_r1 == 10
    assert len(touched_r1) == 10
    batch_evaluate_jobs(db_session, test_user, priority_job_ids=touched_r1, strict_priority_only=True)

    resp1 = await async_client.get("/api/v1/jobs?page=1&size=50&validated_only=true", headers=auth_headers)
    assert resp1.status_code == 200
    d1 = resp1.json()
    assert d1["total"] == 10
    assert d1["locked_count"] == 0
    assert all(not item["is_locked"] for item in d1["items"])
    # Higher-scored jobs (idx >= 8 with FastAPI+PostgreSQL) must beat lower-scored idx < 8
    top_companies = {item["company_name"] for item in d1["items"]}
    assert "Acme Labs 17" in top_companies

    # Run 2: repeat Run 1 URL + same (company, title) on a different URL + 4 genuinely new jobs
    duplicate_same_url = make_payload(17, domain="careers")
    duplicate_diff_url = make_payload(16, domain="mirror")  # Same Acme Labs 16 + Python Developer Role 16!
    brand_new_jobs = [make_payload(i, domain="fresh") for i in range(100, 104)]
    mock_adapter.fetch_jobs = AsyncMock(return_value=[duplicate_same_url, duplicate_diff_url] + brand_new_jobs)

    with patch("backend.app.services.job_service.get_source_adapter", return_value=mock_adapter):
        _, new_r2, _, touched_r2 = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[source],
            search_terms=["Python Developer"],
            locations=["Remote"],
            user=test_user,
            pref=pref,
            max_qualified_limit=10,
        )
    assert new_r2 == 4
    assert len(touched_r2) == 4
    batch_evaluate_jobs(db_session, test_user, priority_job_ids=touched_r2, strict_priority_only=True)

    # Upgrade to Pro plan -> max 15 per run
    test_user.plan_tier = "pro"
    test_user.plan_expires_at = datetime.now(timezone.utc) + timedelta(days=30)
    db_session.commit()

    run3_batch = [make_payload(i, domain="pro") for i in range(200, 222)]
    mock_adapter.fetch_jobs = AsyncMock(return_value=run3_batch)
    with patch("backend.app.services.job_service.get_source_adapter", return_value=mock_adapter):
        _, new_r3, _, touched_r3 = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[source],
            search_terms=["Python Developer"],
            locations=["Remote"],
            user=test_user,
            pref=pref,
            max_qualified_limit=15,
        )
    assert new_r3 == 15
    assert len(touched_r3) == 15

    # Verify zero duplicate (company_name, title) pairs in user's validated list
    items, total, _ = list_jobs(db=db_session, user=test_user, page=1, size=100, validated_only=True)
    fps = [(it.company_name, it.title) for it in items]
    assert len(fps) == len(set(fps))
    assert total == 14  # 10 from Run1 + 4 new from Run2 (Run3 not evaluated into JobMatch yet)



@pytest.mark.asyncio
async def test_razorpay_checkout_order_and_signature_verification(
    async_client: AsyncClient, auth_headers: dict, monkeypatch
):
    # Unconfigured returns 503 honestly
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "")
    unconf = await async_client.post(
        "/api/v1/billing/checkout", headers=auth_headers, json={"plan_id": "sprint"}
    )
    assert unconf.status_code == 503

    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_123456")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "rzp_secret_abcdef")

    mock_order_resp = MagicMock()
    mock_order_resp.status_code = 200
    mock_order_resp.json.return_value = {"id": "order_test_001", "amount": 14900, "currency": "INR"}
    mock_client = MagicMock()
    mock_client.__enter__.return_value.post.return_value = mock_order_resp

    with patch("backend.app.services.billing_service.httpx.Client", return_value=mock_client):
        checkout = await async_client.post(
            "/api/v1/billing/checkout", headers=auth_headers, json={"plan_id": "sprint"}
        )
        assert checkout.status_code == 200
        assert checkout.json()["order_id"] == "order_test_001"
        assert checkout.json()["amount_paise"] == 14900

    # Bad signature -> 400
    bad_verify = await async_client.post(
        "/api/v1/billing/verify",
        headers=auth_headers,
        json={
            "plan_id": "sprint",
            "razorpay_order_id": "order_test_001",
            "razorpay_payment_id": "pay_test_001",
            "razorpay_signature": "bad_signature_1234567890",
        },
    )
    assert bad_verify.status_code == 400

    # Valid HMAC-SHA256 signature upgrades account & adds +10 run credits +5 CV slots
    msg = b"order_test_001|pay_test_001"
    valid_sig = hmac.new(b"rzp_secret_abcdef", msg, hashlib.sha256).hexdigest()

    ok_verify = await async_client.post(
        "/api/v1/billing/verify",
        headers=auth_headers,
        json={
            "plan_id": "sprint",
            "razorpay_order_id": "order_test_001",
            "razorpay_payment_id": "pay_test_001",
            "razorpay_signature": valid_sig,
        },
    )
    assert ok_verify.status_code == 200
    verified = ok_verify.json()
    assert verified["plan_tier"] == "sprint"
    assert verified["extra_run_credits"] == 10
    assert verified["cv_limit"] == 7
    assert verified["jobs_per_run_limit"] == 10

    # Idempotent replay does NOT double-credit
    replay_verify = await async_client.post(
        "/api/v1/billing/verify",
        headers=auth_headers,
        json={
            "plan_id": "sprint",
            "razorpay_order_id": "order_test_001",
            "razorpay_payment_id": "pay_test_001",
            "razorpay_signature": valid_sig,
        },
    )
    assert replay_verify.status_code == 200
    assert replay_verify.json()["extra_run_credits"] == 10
