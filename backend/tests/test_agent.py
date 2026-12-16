import pytest
from httpx import AsyncClient
from backend.app.models.enums import AgentRunStatus


@pytest.mark.asyncio
async def test_agent_dashboard_metrics(async_client: AsyncClient, auth_headers: dict):
    resp = await async_client.get("/api/v1/agent/dashboard", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total_jobs" in data
    assert "strong_matches" in data
    assert "applied_confirmed" in data
    assert "auto_apply_enabled" in data


@pytest.mark.asyncio
async def test_agent_full_cycle_run(async_client: AsyncClient, auth_headers: dict):
    from unittest.mock import AsyncMock, patch
    from backend.app.schemas.job import JobSyncResponse

    # Setup valid preferences first
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Software Engineer"],
            "target_countries": ["India", "Remote"],
            "work_modes": ["remote", "onsite"],
            "posted_within_days": 7,
        },
    )

    # 1. Start agent run (mock live external network calls so CI/offline tests stay deterministic)
    with patch(
        "backend.app.services.agent_service.discover_and_ingest_concurrent",
        new=AsyncMock(return_value=(2, 0, 2, [])),
    ):
        run_resp = await async_client.post(
            "/api/v1/agent/run",
            headers=auth_headers,
            json={"run_type": "FULL_CYCLE"},
        )
    assert run_resp.status_code == 201
    run_data = run_resp.json()
    assert run_data["status"] == AgentRunStatus.COMPLETED.value
    stages = {e["stage"] for e in run_data["events"]}
    assert {"PLANNING", "DISCOVERY", "VALIDATION", "MATCHING", "DECISION", "COMPLETED"}.issubset(stages)
    decision_events = [e for e in run_data["events"] if e["stage"] == "DECISION"]
    assert decision_events and decision_events[0]["event_type"] == "DECISION_MADE"
    run_id = run_data["id"]

    # 2. Retrieve run by id
    detail_resp = await async_client.get(f"/api/v1/agent/runs/{run_id}", headers=auth_headers)
    assert detail_resp.status_code == 200
    assert detail_resp.json()["id"] == run_id

    # 3. List historical runs
    list_resp = await async_client.get("/api/v1/agent/runs", headers=auth_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()["items"]) >= 1

    # 4. Test run status controls (pause, resume, stop)
    pause_resp = await async_client.post(f"/api/v1/agent/runs/{run_id}/pause", headers=auth_headers)
    assert pause_resp.status_code == 200
    assert pause_resp.json()["status"] == AgentRunStatus.PAUSED.value

    resume_resp = await async_client.post(f"/api/v1/agent/runs/{run_id}/resume", headers=auth_headers)
    assert resume_resp.status_code == 200
    assert resume_resp.json()["status"] == AgentRunStatus.RUNNING.value

    stop_resp = await async_client.post(f"/api/v1/agent/runs/{run_id}/stop", headers=auth_headers)
    assert stop_resp.status_code == 200
    assert stop_resp.json()["status"] == AgentRunStatus.STOPPED.value


@pytest.mark.asyncio
async def test_agent_run_requires_target_roles(async_client: AsyncClient, auth_headers: dict):
    # Set target_roles to empty list
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={"target_roles": [], "target_countries": ["India"]},
    )

    # Attempt to start agent -> 400 Bad Request
    resp = await async_client.post(
        "/api/v1/agent/run",
        headers=auth_headers,
        json={"run_type": "FULL_CYCLE"},
    )
    assert resp.status_code == 400
    assert "Target Roles are required" in resp.json()["detail"]

    # Restore preferences
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={"target_roles": ["Python Developer"], "target_countries": ["India"]},
    )


@pytest.mark.asyncio
async def test_agent_run_requires_target_locations(async_client: AsyncClient, auth_headers: dict):
    # Set target_countries to empty list
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={"target_roles": ["Python Developer"], "target_countries": []},
    )

    # Attempt to start agent -> 400 Bad Request
    resp = await async_client.post(
        "/api/v1/agent/run",
        headers=auth_headers,
        json={"run_type": "FULL_CYCLE"},
    )
    assert resp.status_code == 400
    assert "Target Search Locations are required" in resp.json()["detail"]

    # Restore preferences
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={"target_roles": ["Python Developer"], "target_countries": ["India", "Remote"]},
    )


def test_build_targeted_api_queries_uses_cv_skills_and_experience():
    from backend.app.services.agent_service import build_targeted_api_queries

    queries = build_targeted_api_queries(
        target_roles=["Backend Developer (L3)", "Python Developer"],
        cv_skills=["FastAPI", "PostgreSQL"],
        experience_levels=["fresher", "junior"],
    )
    assert "Backend Developer" in queries
    assert "Python Developer" in queries
    assert "Junior Backend Developer FastAPI" in queries
    assert "Backend Developer FastAPI" in queries

    senior_queries = build_targeted_api_queries(
        target_roles=["Backend Developer"],
        cv_skills=["Python"],
        experience_levels=["senior"],
    )
    assert "Backend Developer" in senior_queries
    assert "Backend Developer Python" in senior_queries
    assert all("junior" not in q.lower() for q in senior_queries)


@pytest.mark.asyncio
async def test_concurrent_discovery_deduplicates_across_adapters(db_session):
    from unittest.mock import AsyncMock, MagicMock, patch
    from backend.app.models.job import JobSource
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import discover_and_ingest_concurrent

    src_a = JobSource(name="JSearch", code="jsearch", adapter_class="JSearchAdapter", is_enabled=True)
    src_b = JobSource(name="SerpApi", code="serpapi", adapter_class="SerpApiGoogleJobsAdapter", is_enabled=True)
    db_session.add_all([src_a, src_b])
    db_session.commit()

    shared_payload = JobPayload(
        external_id="ext-1",
        title="Backend Developer",
        company_name="Acme Corp",
        description="FastAPI & PostgreSQL",
        location="Kochi, India",
        is_remote=False,
        application_url="https://careers.acme-tech.io/jobs/101?utm_source=jsearch",
        canonical_url="https://careers.acme-tech.io/jobs/101",
    )
    unique_payload = JobPayload(
        external_id="ext-2",
        title="Python Developer",
        company_name="Beta Labs",
        description="Python backend",
        location="Remote",
        is_remote=True,
        application_url="https://jobs.betalabs.dev/careers/202",
        canonical_url="https://jobs.betalabs.dev/careers/202",
    )

    mock_adapter_a = MagicMock()
    mock_adapter_a.fetch_jobs = AsyncMock(return_value=[shared_payload])
    mock_adapter_b = MagicMock()
    mock_adapter_b.fetch_jobs = AsyncMock(return_value=[shared_payload, unique_payload])

    def _fake_adapter(code, config=None):
        return mock_adapter_a if code == "jsearch" else mock_adapter_b

    with patch("backend.app.services.job_service.get_source_adapter", side_effect=_fake_adapter):
        total_fetched, new_count, rejected_count, touched_ids = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[src_a, src_b],
            search_terms=["Backend Developer"],
            locations=["Kochi"],
        )

    assert total_fetched == 3
    assert rejected_count == 0
    assert new_count == 2  # shared canonical URL deduplicated cleanly in memory
    assert len(touched_ids) == 2


@pytest.mark.asyncio
async def test_pre_db_validator_blocks_irrelevant_jobs_from_database(db_session, test_user):
    from datetime import datetime, timezone
    from unittest.mock import AsyncMock, MagicMock, patch
    from backend.app.models.job import Job, JobSource
    from backend.app.models.user_profile import JobPreference
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import discover_and_ingest_concurrent

    test_user.skills = ["Python", "FastAPI", "PostgreSQL", "Docker"]
    test_user.experience = []
    pref = JobPreference(
        user_profile_id=test_user.id,
        target_roles=["Python Developer"],
        target_countries=["India", "Remote"],
        work_modes=["remote", "onsite"],
        experience_levels=["fresher", "junior"],
        min_match_score=65,
        posted_within_days=7,
    )
    src = JobSource(name="JSearch", code="jsearch", adapter_class="JSearchAdapter", is_enabled=True)
    db_session.add_all([pref, src])
    db_session.commit()

    qualified = JobPayload(
        external_id="good-101",
        title="Junior Python Developer",
        company_name="Clean Tech India",
        description="Build FastAPI, PostgreSQL and Docker backend services.",
        location="Remote",
        is_remote=True,
        skills_required=["Python", "FastAPI", "PostgreSQL"],
        application_url="https://jobs.cleantech.in/python-junior",
        canonical_url="https://jobs.cleantech.in/python-junior",
        posted_at=datetime.now(timezone.utc),
    )
    mismatch_junk = JobPayload(
        external_id="bad-999",
        title="Senior Java Enterprise Architect",
        company_name="Legacy Corp",
        description="Requires 8+ years Java Spring Boot microservices.",
        location="Berlin, Germany",
        is_remote=False,
        skills_required=["Java", "Spring Boot"],
        application_url="https://careers.legacycorp.de/java-architect",
        canonical_url="https://careers.legacycorp.de/java-architect",
        posted_at=datetime.now(timezone.utc),
    )

    mock_adapter = MagicMock()
    mock_adapter.fetch_jobs = AsyncMock(return_value=[qualified, mismatch_junk])

    with patch("backend.app.services.job_service.get_source_adapter", return_value=mock_adapter):
        total_fetched, new_count, rejected_count, touched_ids = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[src],
            search_terms=["Junior Python Developer"],
            locations=["Remote"],
            user=test_user,
            pref=pref,
        )

    assert total_fetched == 2
    assert rejected_count == 1
    assert new_count == 1
    assert len(touched_ids) == 1
    stored_titles = [j.title for j in db_session.query(Job).all()]
    assert "Junior Python Developer" in stored_titles
    assert "Senior Java Enterprise Architect" not in stored_titles


def test_plan_discovery_execution_budgets_waves_and_skips_unconfigured(db_session, test_user):
    from unittest.mock import patch
    from backend.app.models.job import JobSource
    from backend.app.models.user_profile import JobPreference
    from backend.app.services.agent_service import plan_discovery_execution

    sources = [
        JobSource(name="JSearch", code="jsearch", adapter_class="JSearchAdapter", is_enabled=True, config={}),
        JobSource(name="SerpApi", code="serpapi", adapter_class="SerpApiGoogleJobsAdapter", is_enabled=True, config={}),
        JobSource(name="Remotive", code="remotive", adapter_class="RemotiveAdapter", is_enabled=True, config={}),
        JobSource(name="RemoteOK", code="remoteok", adapter_class="RemoteOKAdapter", is_enabled=True, config={}),
    ]
    pref = JobPreference(
        user_profile_id=test_user.id,
        target_roles=["Backend Developer", "Python Developer"],
        target_countries=["Kochi", "Bangalore", "Remote"],
        work_modes=["remote", "onsite"],
        experience_levels=["junior"],
        min_match_score=65,
        posted_within_days=7,
    )

    # With JSearch & SerpApi keys missing, Planner skips metered APIs and schedules Wave 2 only (4 calls max)
    with patch("backend.app.core.config.settings.JSEARCH_RAPIDAPI_KEY", ""), \
         patch("backend.app.core.config.settings.SERPAPI_API_KEY", ""):
        plan = plan_discovery_execution(
            user=test_user,
            pref=pref,
            sources=sources,
            clean_roles=pref.target_roles,
            clean_locations=pref.target_countries,
            allowed_modes=pref.work_modes,
            max_qualified_limit=20,
        )

    assert plan["source_codes"] == ["remotive", "remoteok"]
    assert plan["max_api_calls"] == 6  # 2 remote sources x 3 top queries x 1 call
    assert plan["max_qualified_limit"] == 20


@pytest.mark.asyncio
async def test_wave_discovery_early_stops_and_caps_at_limit(db_session, test_user):
    from datetime import datetime, timezone
    from unittest.mock import AsyncMock, MagicMock, patch
    from backend.app.models.job import JobSource
    from backend.app.models.user_profile import JobPreference
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import discover_and_ingest_concurrent

    test_user.skills = ["Python", "FastAPI", "PostgreSQL", "Docker"]
    test_user.experience = []
    pref = JobPreference(
        user_profile_id=test_user.id,
        target_roles=["Python Developer"],
        target_countries=["Remote"],
        work_modes=["remote"],
        experience_levels=["fresher", "junior"],
        min_match_score=65,
        posted_within_days=7,
    )
    src1 = JobSource(name="JSearch", code="jsearch", adapter_class="JSearchAdapter", is_enabled=True)
    src2 = JobSource(name="Remotive", code="remotive", adapter_class="RemotiveAdapter", is_enabled=True)
    db_session.add_all([pref, src1, src2])
    db_session.commit()

    wave1_jobs = [
        JobPayload(
            external_id=f"w1-{i}",
            title="Junior Python Developer",
            company_name=f"Tech {i}",
            description="Python FastAPI PostgreSQL Docker",
            location="Remote",
            is_remote=True,
            skills_required=["Python", "FastAPI", "PostgreSQL"],
            application_url=f"https://careers.tech{i}.io/python-{i}",
            canonical_url=f"https://careers.tech{i}.io/python-{i}",
            posted_at=datetime.now(timezone.utc),
        )
        for i in range(5)
    ]
    mock_w1 = MagicMock()
    mock_w1.fetch_jobs = AsyncMock(return_value=wave1_jobs)
    mock_w2 = MagicMock()
    mock_w2.fetch_jobs = AsyncMock(return_value=[])

    with patch(
        "backend.app.services.job_service.get_source_adapter",
        side_effect=lambda code, config=None: mock_w1 if code == "jsearch" else mock_w2,
    ):
        total_fetched, new_count, rejected_count, touched_ids = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[src1, src2],
            search_terms=["Junior Python Developer"],
            locations=["Remote"],
            user=test_user,
            pref=pref,
            planned_waves=[[(src1, "Junior Python Developer", "Remote")], [(src2, "Junior Python Developer", "Remote")]],
            max_qualified_limit=3,
        )

    assert total_fetched == 5
    assert new_count == 3  # hard capped at Top 3
    assert rejected_count == 2  # 2 overflow trimmed before DB write
    assert len(touched_ids) == 3
    mock_w2.fetch_jobs.assert_not_called()  # Wave 2 skipped via early-stop!


@pytest.mark.asyncio
async def test_adapter_raw_count_and_stale_title_date_filter(db_session, test_user):
    from datetime import datetime, timezone
    from unittest.mock import AsyncMock, MagicMock, patch
    from backend.app.models.job import JobSource
    from backend.app.models.user_profile import JobPreference
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import discover_and_ingest_concurrent

    test_user.skills = ["Python", "Django", "FastAPI"]
    test_user.experience = []
    pref = JobPreference(
        user_profile_id=test_user.id,
        target_roles=["Python Developer"],
        target_countries=["India"],
        work_modes=["remote", "onsite"],
        experience_levels=["fresher", "junior"],
        min_match_score=65,
        posted_within_days=7,
    )
    src = JobSource(name="Remotive", code="remotive", adapter_class="RemotiveAdapter", is_enabled=True)
    db_session.add_all([pref, src])
    db_session.commit()

    stale_title_job = JobPayload(
        external_id="stale-1",
        title="CT CSG Technosol Pvt Ltd 3 months ago Full Stack Python Developer",
        company_name="Sptix AI LLP",
        description="Python Django FastAPI fresher role",
        location="Uttar Pradesh, India",
        is_remote=False,
        skills_required=["Python", "Django", "FastAPI"],
        application_url="https://careers.sptix.in/jobs/1",
        canonical_url="https://careers.sptix.in/jobs/1",
        posted_at=datetime.now(timezone.utc),
    )
    mock_adapter = MagicMock()
    mock_adapter.last_raw_count = 20
    mock_adapter.last_filter_breakdown = {"role_mismatch": 12, "location_or_work_mode": 7}
    mock_adapter.fetch_jobs = AsyncMock(return_value=[stale_title_job])

    breakdown = {}
    with patch("backend.app.services.job_service.get_source_adapter", return_value=mock_adapter):
        total_fetched, new_count, rejected_count, touched_ids = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[src],
            search_terms=["Python Developer"],
            locations=["India"],
            user=test_user,
            pref=pref,
            rejection_breakdown=breakdown,
        )

    assert total_fetched == 20
    assert new_count == 0
    assert len(touched_ids) == 0
    assert rejected_count == 20
    assert breakdown.get("role_mismatch") == 12
    assert breakdown.get("location_or_work_mode") == 7
    assert breakdown.get("expired_date") == 1
