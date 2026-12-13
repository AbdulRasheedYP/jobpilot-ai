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
        new=AsyncMock(return_value=(2, 0, [])),
    ):
        run_resp = await async_client.post(
            "/api/v1/agent/run",
            headers=auth_headers,
            json={"run_type": "FULL_CYCLE"},
        )
    assert run_resp.status_code == 201
    run_data = run_resp.json()
    assert run_data["status"] == AgentRunStatus.COMPLETED.value
    assert len(run_data["events"]) >= 3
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
        target_roles=["Backend Developer", "Python Developer"],
        cv_skills=["FastAPI", "PostgreSQL"],
        experience_levels=["fresher", "junior"],
    )
    assert "Backend Developer" in queries
    assert "Backend Developer FastAPI" in queries
    assert "Junior Backend Developer" in queries
    assert "Python Developer FastAPI" in queries

    senior_queries = build_targeted_api_queries(
        target_roles=["Backend Developer"],
        cv_skills=["Python"],
        experience_levels=["senior"],
    )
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
        total_fetched, new_count, touched_ids = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[src_a, src_b],
            search_terms=["Backend Developer"],
            locations=["Kochi"],
        )

    assert total_fetched == 3
    assert new_count == 2  # shared canonical URL deduplicated cleanly in memory
    assert len(touched_ids) == 2
