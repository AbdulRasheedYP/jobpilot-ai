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
async def test_free_plan_unlocks_top_10_jobs_and_masks_bonus_teasers(
    async_client: AsyncClient, auth_headers: dict, test_user: UserProfile, db_session
):
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Python Developer"],
            "target_countries": ["Remote"],
            "min_match_score": 60,
        },
    )

    source = JobSource(
        id=uuid.uuid4(),
        name="Remotive Test",
        code="remotive_quota_test",
        adapter_class="RemotiveAdapter",
        is_enabled=True,
    )
    db_session.add(source)
    db_session.flush()

    for idx in range(12):
        job = Job(
            id=uuid.uuid4(),
            source_id=source.id,
            external_id=f"qjob-{idx}",
            company_name=f"Real Company {idx}",
            title=f"Python Engineer #{idx}",
            description="Great backend role",
            raw_payload={},
            location="Remote",
            is_remote=True,
            skills_required=["Python"],
            application_url=f"https://careers{idx}.example.org/apply",
            canonical_url=f"https://careers{idx}.example.org/apply",
            is_active=True,
        )
        db_session.add(job)
        db_session.flush()
        match = JobMatch(
            id=uuid.uuid4(),
            job_id=job.id,
            user_profile_id=test_user.id,
            overall_score=float(95 - idx),
            eligibility_passed=True,
            decision_reasons=[],
            eligibility_details={"validation_steps": [], "reasons": []},
            score_breakdown={},
            matched_skills=["Python"],
            missing_skills=[],
        )
        db_session.add(match)
    db_session.commit()

    # On Free plan -> Top 10 unlocked, #11 & #12 masked cleanly
    free_resp = await async_client.get(
        "/api/v1/jobs?page=1&size=50&validated_only=true", headers=auth_headers
    )
    assert free_resp.status_code == 200
    payload = free_resp.json()
    assert payload["total"] == 12
    assert payload["unlocked_limit"] == 10
    assert payload["locked_count"] == 2
    assert sum(1 for j in payload["items"] if not j["is_locked"]) == 10
    assert sum(1 for j in payload["items"] if j["is_locked"]) == 2
    locked_item = next(j for j in payload["items"] if j["is_locked"])
    assert locked_item["company_name"] == "Unlock Employer"
    assert locked_item["application_url"] == ""

    # Verify DB job record itself was NEVER mutated
    db_job = db_session.query(Job).filter(Job.id == uuid.UUID(locked_item["id"])).first()
    assert db_job.company_name.startswith("Real Company")

    # On Pro plan -> all 12 unlocked
    test_user.plan_tier = "pro"
    test_user.plan_expires_at = datetime.now(timezone.utc) + timedelta(days=30)
    db_session.commit()

    pro_resp = await async_client.get(
        "/api/v1/jobs?page=1&size=50&validated_only=true", headers=auth_headers
    )
    assert pro_resp.status_code == 200
    pro_data = pro_resp.json()
    assert pro_data["locked_count"] == 0
    assert all(not j["is_locked"] for j in pro_data["items"])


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
    assert verified["jobs_per_run_limit"] == 25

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
