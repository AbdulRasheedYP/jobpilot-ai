import uuid
import pytest
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient
from backend.app.models.job import Job, JobSource
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.services.matching_engine import check_eligibility, evaluate_and_save_match
from backend.app.adapters.sources.base import is_valid_external_job_url


def test_url_validation_rejects_mock_and_placeholder_urls():
    assert is_valid_external_job_url("https://remotive.com/remote-jobs/software-dev/python-dev-123") is True
    assert is_valid_external_job_url("http://localhost:8000/mock/apply/1") is False
    assert is_valid_external_job_url("https://example.com/jobs/1") is False
    assert is_valid_external_job_url("javascript:alert(1)") is False
    assert is_valid_external_job_url("") is False


@pytest.mark.asyncio
async def test_saas_multi_user_registration_and_isolation(async_client: AsyncClient):
    # 1. Register User A
    reg_a = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Alice Developer",
            "email": "alice@saas-test.com",
            "password": "AlicePassword123!",
            "confirm_password": "AlicePassword123!",
        },
    )
    assert reg_a.status_code == 201
    token_a = reg_a.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # 2. Register duplicate email -> 409 Conflict
    dup_a = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Alice Clone",
            "email": "ALICE@saas-test.com",
            "password": "AlicePassword123!",
            "confirm_password": "AlicePassword123!",
        },
    )
    assert dup_a.status_code == 409

    # 3. Register User B
    reg_b = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Bob Analyst",
            "email": "bob@saas-test.com",
            "password": "BobPassword123!",
            "confirm_password": "BobPassword123!",
        },
    )
    assert reg_b.status_code == 201
    token_b = reg_b.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 4. Login with nonexistent email must NOT fall back to Alice or Bob
    bad_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@saas-test.com", "password": "AlicePassword123!"},
    )
    assert bad_login.status_code == 401

    # 5. Update Alice profile & verify Bob does not see Alice's skills
    await async_client.put(
        "/api/v1/profile",
        headers=headers_a,
        json={"skills": ["Python", "FastAPI", "PostgreSQL"]},
    )
    prof_a = await async_client.get("/api/v1/profile", headers=headers_a)
    prof_b = await async_client.get("/api/v1/profile", headers=headers_b)
    assert prof_a.json()["skills"] == ["Python", "FastAPI", "PostgreSQL"]
    assert prof_b.json()["skills"] == []


@pytest.mark.asyncio
async def test_three_layer_validation_and_validated_only_filter(
    async_client: AsyncClient,
    auth_headers: dict,
    test_user: UserProfile,
    db_session,
):
    # Configure candidate as fresher Python developer in India/Remote with min salary 6 LPA
    await async_client.put(
        "/api/v1/profile",
        headers=auth_headers,
        json={
            "skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
            "experience": [],
            "education": [{"institution": "CUSAT", "degree": "B.Tech CS", "graduation_year": 2025}],
        },
    )
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Python Developer"],
            "target_countries": ["India", "Remote"],
            "work_modes": ["remote", "hybrid"],
            "experience_levels": ["fresher", "junior"],
            "min_salary": 6,
            "max_salary": 12,
            "currency": "INR",
            "min_match_score": 65,
            "posted_within_days": 14,
        },
    )

    real_source = JobSource(
        id=uuid.uuid4(),
        name="Remotive Official Feed",
        code=f"remotive_test_{uuid.uuid4().hex[:6]}",
        adapter_class="RemotiveAdapter",
        is_enabled=True,
        permits_auto_apply=False,
    )
    db_session.add(real_source)
    db_session.flush()

    now = datetime.now(timezone.utc)
    # Job 1: Validated strong match
    good_job = Job(
        id=uuid.uuid4(),
        source_id=real_source.id,
        external_id="good-1",
        title="Junior Python Developer",
        company_name="Real Tech Pvt Ltd",
        description="Looking for Python, FastAPI, PostgreSQL developer.",
        location="Remote",
        is_remote=True,
        experience_level="junior",
        skills_required=["Python", "FastAPI", "PostgreSQL"],
        application_url="https://careers.realtech.io/jobs/python-dev",
        canonical_url="https://careers.realtech.io/jobs/python-dev",
        posted_at=now - timedelta(days=2),
        is_active=True,
    )
    # Job 2: Fails Step 2 (Senior 6+ yrs for fresher user)
    senior_job = Job(
        id=uuid.uuid4(),
        source_id=real_source.id,
        external_id="senior-2",
        title="Senior Python Architect",
        company_name="Enterprise Corp",
        description="Requires 8+ years of Python architecture experience.",
        location="Remote",
        is_remote=True,
        experience_level="senior",
        skills_required=["Python", "FastAPI"],
        application_url="https://careers.enterprise.io/jobs/arch",
        canonical_url="https://careers.enterprise.io/jobs/arch",
        posted_at=now - timedelta(days=1),
        is_active=True,
    )
    # Job 3: Fails Step 1 (Salary below 6 LPA)
    low_sal_job = Job(
        id=uuid.uuid4(),
        source_id=real_source.id,
        external_id="low-sal-3",
        title="Python Developer",
        company_name="Budget Tech",
        description="Python FastAPI role.",
        location="Remote",
        is_remote=True,
        salary_min=200000,
        salary_max=300000,
        currency="INR",
        skills_required=["Python", "FastAPI"],
        application_url="https://careers.budgettech.io/jobs/py",
        canonical_url="https://careers.budgettech.io/jobs/py",
        posted_at=now - timedelta(days=1),
        is_active=True,
    )
    db_session.add_all([good_job, senior_job, low_sal_job])
    db_session.commit()

    db_session.refresh(test_user)
    m1 = evaluate_and_save_match(db_session, test_user, good_job)
    m2 = evaluate_and_save_match(db_session, test_user, senior_job)
    m3 = evaluate_and_save_match(db_session, test_user, low_sal_job)

    assert m1.eligibility_passed is True
    assert m1.overall_score >= 65.0
    assert len(m1.eligibility_details["validation_steps"]) == 4
    assert all(s["status"] == "PASS" for s in m1.eligibility_details["validation_steps"])

    assert m2.eligibility_passed is False
    assert m2.eligibility_details["experience_compatibility"] == "FAIL"

    assert m3.eligibility_passed is False
    assert m3.eligibility_details["salary_compatibility"] == "FAIL"

    # Validated-only list must return ONLY good_job
    list_resp = await async_client.get("/api/v1/jobs?validated_only=true", headers=auth_headers)
    assert list_resp.status_code == 200
    items = list_resp.json()["items"]
    returned_ids = [item["id"] for item in items]
    assert str(good_job.id) in returned_ids
    assert str(senior_job.id) not in returned_ids
    assert str(low_sal_job.id) not in returned_ids
    assert len(items[0]["validation_steps"]) == 4
