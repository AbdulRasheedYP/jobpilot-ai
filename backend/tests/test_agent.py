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

    mock_sync = JobSyncResponse(
        status="completed",
        source_code="remotive",
        total_fetched=2,
        new_jobs=0,
        updated_jobs=2,
        skipped_jobs=0,
    )

    # 1. Start agent run (mock live external network calls so CI/offline tests stay deterministic)
    with patch("backend.app.services.agent_service.ingest_jobs_from_source", new=AsyncMock(return_value=mock_sync)):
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
