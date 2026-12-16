import uuid
import pytest
from httpx import AsyncClient
from backend.app.models.job import Job, JobSource, Company
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.services.matching_engine import check_eligibility, calculate_match_score


def test_eligibility_company_excluded():
    user = UserProfile(id=uuid.uuid4(), full_name="Jane", email="jane@test.com", hashed_password="pw")
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer"],
        excluded_companies=["Spammy Tech Ltd"],
    )
    job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Spammy Tech Ltd",
        description="Coding in Python",
        location="Remote",
        is_remote=True,
        application_url="http://test/1",
        canonical_url="http://test/1",
    )
    passed, details, reasons = check_eligibility(user, pref, job)
    assert passed is False
    assert details["company_exclusion"] == "FAIL"
    assert "excluded companies" in reasons[0]


def test_eligibility_role_mismatch():
    user = UserProfile(id=uuid.uuid4(), full_name="Jane", email="jane@test.com", hashed_password="pw")
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Backend Developer", "Python Developer"],
    )
    job = Job(
        id=uuid.uuid4(),
        title="Registered Staff Nurse",
        company_name="City Hospital",
        description="Healthcare nursing duties",
        location="Remote",
        is_remote=True,
        application_url="http://test/2",
        canonical_url="http://test/2",
    )
    passed, details, reasons = check_eligibility(user, pref, job)
    assert passed is False
    assert details["role_suitability"] == "FAIL"


def test_match_score_strong_fit():
    user = UserProfile(
        id=uuid.uuid4(),
        full_name="Jane Doe",
        email="jane@test.com",
        hashed_password="pw",
        skills=["Python", "FastAPI", "PostgreSQL", "Docker"],
        education=[{"institution": "Tech Uni", "degree": "B.Tech Computer Science", "graduation_year": 2024}],
        experience=[{"company": "Intern Co", "title": "Junior Python Dev"}],
    )
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer", "Backend Developer"],
        work_modes=["remote"],
    )
    job = Job(
        id=uuid.uuid4(),
        title="Junior Python Developer",
        company_name="Innovate Corp",
        description="Looking for Junior Python Developer with FastAPI and PostgreSQL skills.",
        skills_required=["Python", "FastAPI", "PostgreSQL"],
        location="Remote",
        is_remote=True,
        experience_level="junior",
        application_url="http://test/3",
        canonical_url="http://test/3",
    )

    result = calculate_match_score(user, pref, job)
    assert result["overall_score"] >= 80.0
    assert len(result["matched_skills"]) >= 2
    assert len(result["decision_reasons"]) >= 4

    # Verify score breakdown adds up to overall score
    breakdown = result["score_breakdown"]
    breakdown_sum = sum(breakdown.values())
    assert abs(breakdown_sum - result["overall_score"]) < 0.2


def test_compound_fullstack_and_cv_verified_software_engineer_alignment():
    user = UserProfile(
        id=uuid.uuid4(),
        full_name="Rasheed YP",
        email="rasheed@test.com",
        hashed_password="pw",
        skills=["Python", "Django", "FastAPI", "React.js"],
        education=[{"institution": "Calicut", "degree": "B.Com", "graduation_year": 2025}],
    )
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Backend Developer", "Full-Stack Developer"],
        target_countries=["India"],
        work_modes=["remote", "onsite"],
        experience_levels=["fresher"],
    )

    fullstack_job = Job(
        id=uuid.uuid4(),
        title="Python Fullstack Engineer",
        company_name="Kochi Labs",
        description="Build apps with Python, Django, FastAPI, React.js.",
        skills_required=["Python", "Django", "React.js"],
        location="Kochi, India",
        is_remote=False,
        application_url="https://kochilabs.io/jobs/1",
        canonical_url="https://kochilabs.io/jobs/1",
    )
    passed_fs, _, _ = check_eligibility(user, pref, fullstack_job)
    assert passed_fs is True
    score_fs = calculate_match_score(user, pref, fullstack_job)
    assert score_fs["score_breakdown"]["role_match"] >= 18.0

    sde_job = Job(
        id=uuid.uuid4(),
        title="Associate Software Engineer",
        company_name="Tech India",
        description="Entry level engineer working on Django REST APIs and FastAPI services.",
        skills_required=["Django", "FastAPI"],
        location="Bengaluru, India",
        is_remote=False,
        application_url="https://techindia.io/jobs/2",
        canonical_url="https://techindia.io/jobs/2",
    )
    passed_sde, details_sde, _ = check_eligibility(user, pref, sde_job)
    assert passed_sde is True
    assert details_sde["role_suitability"] == "PASS"
    score_sde = calculate_match_score(user, pref, sde_job)
    assert score_sde["score_breakdown"]["role_match"] >= 18.0


@pytest.mark.asyncio
async def test_matches_api_flow(async_client: AsyncClient, auth_headers: dict):
    # 1. Sync jobs first so there are listings in DB
    sync_resp = await async_client.post(
        "/api/v1/jobs/sync",
        headers=auth_headers,
        json={"source_code": "mock_portal", "query": "Python"},
    )
    assert sync_resp.status_code == 200

    # 2. Trigger match evaluation
    eval_resp = await async_client.post(
        "/api/v1/matches/evaluate",
        headers=auth_headers,
        json={"limit": 10},
    )
    assert eval_resp.status_code == 200
    eval_data = eval_resp.json()
    assert eval_data["status"] == "completed"
    assert eval_data["evaluated_count"] >= 1

    # 3. Retrieve matches list
    list_resp = await async_client.get("/api/v1/matches", headers=auth_headers)
    assert list_resp.status_code == 200
    matches_data = list_resp.json()
    assert matches_data["total"] >= 1
    assert len(matches_data["items"]) >= 1

    first_match = matches_data["items"][0]
    match_id = first_match["id"]
    assert "overall_score" in first_match
    assert "score_breakdown" in first_match
    assert "decision_reasons" in first_match

    # 4. Filter matches by min_score
    filtered_resp = await async_client.get(
        "/api/v1/matches?min_score=60.0",
        headers=auth_headers,
    )
    assert filtered_resp.status_code == 200
    for m in filtered_resp.json()["items"]:
        assert m["overall_score"] >= 60.0

    # 5. Retrieve specific match deep-dive details
    detail_resp = await async_client.get(f"/api/v1/matches/{match_id}", headers=auth_headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == match_id
    assert "skills_match" in detail["score_breakdown"]


def test_eligibility_location_strict_mismatch():
    user = UserProfile(id=uuid.uuid4(), full_name="Jane", email="jane@test.com", hashed_password="pw")
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer"],
        target_countries=["Kochi", "Kerala"],
        work_modes=["onsite", "hybrid"],
    )
    job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Tokyo AI Corp",
        description="Coding in Python",
        location="Tokyo, Japan",
        is_remote=False,
        application_url="http://test/loc",
        canonical_url="http://test/loc",
    )
    passed, details, reasons = check_eligibility(user, pref, job)
    assert passed is False
    assert details["work_mode"] == "FAIL"
    assert "does not match candidate target search locations" in reasons[0]


def test_eligibility_date_freshness_expired():
    from datetime import datetime, timezone, timedelta
    user = UserProfile(id=uuid.uuid4(), full_name="Jane", email="jane@test.com", hashed_password="pw")
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer"],
        target_countries=["India"],
        work_modes=["remote"],
        posted_within_days=3,
    )
    old_date = datetime.now(timezone.utc) - timedelta(days=10)
    job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Acme Corp",
        description="Coding in Python",
        location="Remote",
        is_remote=True,
        posted_at=old_date,
        application_url="http://test/old",
        canonical_url="http://test/old",
    )
    passed, details, reasons = check_eligibility(user, pref, job)
    assert passed is False
    assert details["date_freshness"] == "FAIL"
    assert "older than the 3-day search threshold" in reasons[0]


def test_strict_kerala_rejects_tamil_nadu_and_foreign_remote():
    user = UserProfile(
        id=uuid.uuid4(),
        full_name="Arjun",
        email="arjun@test.com",
        hashed_password="pw",
        preferred_locations=["India", "Chennai"],  # Stale profile value must NOT override pref.target_countries
    )
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer"],
        target_countries=["Kerala"],
        work_modes=["remote", "onsite"],
    )

    tn_job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Chennai Tech",
        description="Python Django role",
        location="Chennai, Tamil Nadu, India",
        is_remote=False,
        application_url="https://chennaitech.io/jobs/1",
        canonical_url="https://chennaitech.io/jobs/1",
    )
    ok_tn, det_tn, _ = check_eligibility(user, pref, tn_job)
    assert ok_tn is False
    assert det_tn["work_mode"] == "FAIL"

    us_remote_job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="SF Remote",
        description="Remote Python job",
        location="San Francisco, CA, United States",
        is_remote=True,
        application_url="https://sfremote.io/jobs/1",
        canonical_url="https://sfremote.io/jobs/1",
    )
    ok_us, det_us, _ = check_eligibility(user, pref, us_remote_job)
    assert ok_us is False
    assert det_us["work_mode"] == "FAIL"

    kochi_job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Infopark Studio",
        description="Python FastAPI job in Infopark",
        location="Kochi, Keralam, India",
        is_remote=False,
        application_url="https://infopark.io/jobs/1",
        canonical_url="https://infopark.io/jobs/1",
    )
    ok_kochi, _, _ = check_eligibility(user, pref, kochi_job)
    assert ok_kochi is True


def test_strict_fresher_rejects_experienced_and_mid_level_jobs():
    user = UserProfile(id=uuid.uuid4(), full_name="Arjun", email="arjun2@test.com", hashed_password="pw")
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer"],
        target_countries=["Kerala"],
        work_modes=["remote", "onsite"],
        experience_levels=["fresher"],
    )

    two_plus_job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Kochi Co",
        description="Looking for a developer with 2+ years of experience in Django and FastAPI.",
        location="Kochi, Kerala",
        is_remote=False,
        application_url="https://kochico.io/jobs/2plus",
        canonical_url="https://kochico.io/jobs/2plus",
    )
    ok_2p, det_2p, _ = check_eligibility(user, pref, two_plus_job)
    assert ok_2p is False
    assert det_2p["experience_compatibility"] == "FAIL"

    range_job = Job(
        id=uuid.uuid4(),
        title="Backend Python Engineer",
        company_name="Kochi Co 2",
        description="Experience required: 1-3 years in Python backend APIs.",
        location="Kochi, Kerala",
        is_remote=False,
        experience_level="mid",
        application_url="https://kochico.io/jobs/1to3",
        canonical_url="https://kochico.io/jobs/1to3",
    )
    ok_rng, det_rng, _ = check_eligibility(user, pref, range_job)
    assert ok_rng is False
    assert det_rng["experience_compatibility"] == "FAIL"

    fresher_job = Job(
        id=uuid.uuid4(),
        title="Junior Python Trainee",
        company_name="Kochi Starter",
        description="Freshers with 0-1 years experience welcome. Python & Django.",
        location="Kochi, Kerala",
        is_remote=False,
        experience_level="fresher",
        application_url="https://kochistarter.io/jobs/fresh",
        canonical_url="https://kochistarter.io/jobs/fresh",
    )
    ok_fr, _, _ = check_eligibility(user, pref, fresher_job)
    assert ok_fr is True


def test_strict_remote_only_work_mode_rejects_onsite_jobs():
    user = UserProfile(id=uuid.uuid4(), full_name="Maya", email="maya@test.com", hashed_password="pw")
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=["Python Developer"],
        target_countries=["Kerala", "Remote"],
        work_modes=["remote"],
    )
    onsite_kochi_job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Infopark Tech",
        description="Full-time onsite in Kochi",
        location="Kochi, Kerala",
        is_remote=False,
        application_url="https://infopark.io/jobs/onsite",
        canonical_url="https://infopark.io/jobs/onsite",
    )
    ok_onsite, det_onsite, _ = check_eligibility(user, pref, onsite_kochi_job)
    assert ok_onsite is False
    assert det_onsite["work_mode"] == "FAIL"

    remote_job = Job(
        id=uuid.uuid4(),
        title="Python Developer",
        company_name="Remote Tech",
        description="100% remote Python role",
        location="Remote",
        is_remote=True,
        application_url="https://remotetech.io/jobs/1",
        canonical_url="https://remotetech.io/jobs/1",
    )
    ok_rem, _, _ = check_eligibility(user, pref, remote_job)
    assert ok_rem is True


@pytest.mark.asyncio
async def test_updating_preferences_revalidates_existing_matches(
    async_client: AsyncClient, auth_headers: dict, test_user: UserProfile, db_session
):
    from backend.app.models.job import Job, JobSource
    from backend.app.models.job_match import JobMatch

    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Python Developer"],
            "target_countries": ["India"],
            "work_modes": ["remote", "onsite"],
            "experience_levels": ["fresher", "junior"],
            "min_match_score": 50,
            "posted_within_days": 7,
        },
    )

    src = JobSource(id=uuid.uuid4(), name="Test", code="pref_reval_test", adapter_class="RemotiveAdapter", is_enabled=True)
    db_session.add(src)
    db_session.flush()

    tn_job = Job(
        id=uuid.uuid4(),
        source_id=src.id,
        external_id="tn-1",
        company_name="Chennai Tech",
        title="Python Developer",
        description="Python backend role",
        location="Chennai, Tamil Nadu",
        is_remote=False,
        skills_required=["Python"],
        application_url="https://chennai.io/1",
        canonical_url="https://chennai.io/1",
        is_active=True,
    )
    kochi_job = Job(
        id=uuid.uuid4(),
        source_id=src.id,
        external_id="kl-1",
        company_name="Kochi Tech",
        title="Python Developer",
        description="Python backend role",
        location="Kochi, Kerala",
        is_remote=False,
        skills_required=["Python"],
        application_url="https://kochi.io/1",
        canonical_url="https://kochi.io/1",
        is_active=True,
    )
    db_session.add_all([tn_job, kochi_job])
    db_session.flush()

    db_session.add_all([
        JobMatch(
            id=uuid.uuid4(),
            job_id=tn_job.id,
            user_profile_id=test_user.id,
            overall_score=85.0,
            eligibility_passed=True,
            decision_reasons=[],
            eligibility_details={},
            score_breakdown={},
            matched_skills=["Python"],
            missing_skills=[],
        ),
        JobMatch(
            id=uuid.uuid4(),
            job_id=kochi_job.id,
            user_profile_id=test_user.id,
            overall_score=85.0,
            eligibility_passed=True,
            decision_reasons=[],
            eligibility_details={},
            score_breakdown={},
            matched_skills=["Python"],
            missing_skills=[],
        ),
    ])
    db_session.commit()

    # Tighten location strictly to Kerala -> Chennai must immediately drop out on /jobs?validated_only=true
    upd = await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={"target_countries": ["Kerala"]},
    )
    assert upd.status_code == 200

    jobs_resp = await async_client.get("/api/v1/jobs?validated_only=true", headers=auth_headers)
    assert jobs_resp.status_code == 200
    titles_locs = [item["location"] for item in jobs_resp.json()["items"]]
    assert "Kochi, Kerala" in titles_locs
    assert "Chennai, Tamil Nadu" not in titles_locs

