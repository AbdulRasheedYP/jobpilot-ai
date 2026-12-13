import uuid
import pytest
from unittest.mock import AsyncMock, patch
from httpx import AsyncClient
from backend.app.models.job import Job, JobSource
from backend.app.models.enums import AgentRunStatus


@pytest.mark.asyncio
async def test_job_bookmark_and_saved_filter(async_client: AsyncClient, auth_headers: dict, db_session):
    source = JobSource(
        id=uuid.uuid4(),
        name="Adzuna Test",
        code="adzuna",
        adapter_class="AdzunaAdapter",
        is_enabled=True,
    )
    job = Job(
        id=uuid.uuid4(),
        source_id=source.id,
        external_id="bk-001",
        company_name="Acme Systems",
        title="Backend Python Developer",
        description="FastAPI + PostgreSQL developer",
        raw_payload={},
        location="Kochi, India",
        is_remote=False,
        skills_required=["Python", "FastAPI"],
        application_url="https://acme.example.com/jobs/1",
        canonical_url="https://acme.example.com/jobs/1",
        is_active=True,
    )
    db_session.add_all([source, job])
    db_session.commit()

    # Toggle bookmark ON
    save_resp = await async_client.post(f"/api/v1/jobs/{job.id}/bookmark", headers=auth_headers)
    assert save_resp.status_code == 200
    assert save_resp.json()["is_saved"] is True

    # Filter saved_only=true returns bookmarked job with is_saved=True
    list_resp = await async_client.get("/api/v1/jobs?saved_only=true", headers=auth_headers)
    assert list_resp.status_code == 200
    items = list_resp.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == str(job.id)
    assert items[0]["is_saved"] is True

    # Remove bookmark via DELETE
    del_resp = await async_client.delete(f"/api/v1/jobs/{job.id}/bookmark", headers=auth_headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["is_saved"] is False

    empty_resp = await async_client.get("/api/v1/jobs?saved_only=true", headers=auth_headers)
    assert empty_resp.status_code == 200
    assert empty_resp.json()["items"] == []


@pytest.mark.asyncio
async def test_application_pipeline_stage_and_notes(async_client: AsyncClient, auth_headers: dict, db_session):
    source = JobSource(
        id=uuid.uuid4(),
        name="RemoteOK Test",
        code="remoteok",
        adapter_class="RemoteOKAdapter",
        is_enabled=True,
    )
    job = Job(
        id=uuid.uuid4(),
        source_id=source.id,
        external_id="pipe-001",
        company_name="CloudSoft",
        title="Software Engineer",
        description="Python backend",
        raw_payload={},
        location="Remote",
        is_remote=True,
        skills_required=["Python"],
        application_url="https://cloudsoft.example.com/apply/1",
        canonical_url="https://cloudsoft.example.com/apply/1",
        is_active=True,
    )
    db_session.add_all([source, job])
    db_session.commit()

    mark_resp = await async_client.post(
        "/api/v1/applications/mark-applied",
        headers=auth_headers,
        json={"job_id": str(job.id)},
    )
    assert mark_resp.status_code == 201
    app_id = mark_resp.json()["id"]
    assert mark_resp.json()["pipeline_stage"] == "APPLIED"

    # Update pipeline stage + notes
    patch_resp = await async_client.patch(
        f"/api/v1/applications/{app_id}",
        headers=auth_headers,
        json={"pipeline_stage": "INTERVIEWING", "notes": "Technical round Friday 3 PM"},
    )
    assert patch_resp.status_code == 200
    data = patch_resp.json()
    assert data["pipeline_stage"] == "INTERVIEWING"
    assert data["notes"] == "Technical round Friday 3 PM"

    # Reject unknown stage cleanly
    bad_resp = await async_client.patch(
        f"/api/v1/applications/{app_id}",
        headers=auth_headers,
        json={"pipeline_stage": "UNKNOWN_STAGE"},
    )
    assert bad_resp.status_code == 400


@pytest.mark.asyncio
async def test_change_password_success_and_wrong_current(async_client: AsyncClient, auth_headers: dict):
    # Wrong current password -> 400
    bad_resp = await async_client.post(
        "/api/v1/auth/change-password",
        headers=auth_headers,
        json={
            "current_password": "WrongPassword!",
            "new_password": "NewPassword123!",
            "confirm_password": "NewPassword123!",
        },
    )
    assert bad_resp.status_code == 400

    # Correct current password -> 200, then can log in with new password
    ok_resp = await async_client.post(
        "/api/v1/auth/change-password",
        headers=auth_headers,
        json={
            "current_password": "ValidPass123!",
            "new_password": "NewPassword123!",
            "confirm_password": "NewPassword123!",
        },
    )
    assert ok_resp.status_code == 200

    login_resp = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "candidate@example.com", "password": "NewPassword123!"},
    )
    assert login_resp.status_code == 200
    assert "access_token" in login_resp.json()


@pytest.mark.asyncio
async def test_background_agent_run_returns_immediately_and_honors_stop(
    async_client: AsyncClient,
    auth_headers: dict,
):
    await async_client.put(
        "/api/v1/preferences",
        headers=auth_headers,
        json={
            "target_roles": ["Backend Developer"],
            "target_countries": ["Remote"],
            "work_modes": ["remote", "onsite"],
            "posted_within_days": 7,
        },
    )

    with patch("backend.app.services.agent_service._execute_cycle_background", new=AsyncMock()):
        resp = await async_client.post(
            "/api/v1/agent/run",
            headers=auth_headers,
            json={"run_type": "FULL_CYCLE", "limit": 15, "background": True},
        )
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == AgentRunStatus.RUNNING.value

    stop_resp = await async_client.post(
        f"/api/v1/agent/runs/{data['id']}/stop",
        headers=auth_headers,
    )
    assert stop_resp.status_code == 200
    assert stop_resp.json()["status"] == AgentRunStatus.STOPPED.value


def test_location_aliases_for_kerala_and_indian_cities():
    from backend.app.services.matching_engine import _location_matches

    assert _location_matches(["kochi, kerala"], "Kochi, Keralam, India".lower()) is True
    assert _location_matches(["kochi"], "Ernakulam, Keralam, India".lower()) is True
    assert _location_matches(["bangalore, india"], "Bengaluru, Karnataka, India".lower()) is True
    assert _location_matches(["kochi, kerala"], "Berlin, Germany".lower()) is False


def test_long_external_id_clamping_and_fail_run_rollback(db_session):
    import uuid as _uuid
    from unittest.mock import MagicMock
    from backend.app.models.job import Job, JobSource
    from backend.app.models.agent_event import AgentRun
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import _normalize_external_id, upsert_jobs_batch
    from backend.app.services.agent_service import _fail_run

    very_long_id = "A" * 400
    safe_id = _normalize_external_id(very_long_id, "https://example.com/job/1")
    assert len(safe_id) <= 255
    assert safe_id == _normalize_external_id(very_long_id, "https://example.com/job/1")

    src = JobSource(
        id=_uuid.uuid4(),
        name="JSearch Long ID",
        code="jsearch_long_id_test",
        adapter_class="JSearchAdapter",
        is_enabled=True,
    )
    db_session.add(src)
    db_session.commit()

    payload = JobPayload(
        external_id=very_long_id,
        title="X" * 320,
        company_name="C" * 300,
        description="Python backend",
        location="L" * 300,
        is_remote=True,
        application_url="https://careers.techcorp.io/jobs/long-job-1",
        canonical_url="https://careers.techcorp.io/jobs/long-job-1",
    )
    new_cnt, _, _, touched = upsert_jobs_batch(db=db_session, fetched_items=[(src, payload)])
    assert new_cnt == 1
    stored = db_session.query(Job).filter(Job.id == touched[0]).first()
    assert len(stored.external_id) <= 255
    assert len(stored.title) <= 255
    assert len(stored.company_name) <= 255
    assert len(stored.location) <= 255

    # Verify _fail_run always rolls back before marking FAILED
    fake_run = AgentRun(id=_uuid.uuid4(), user_profile_id=_uuid.uuid4(), status=AgentRunStatus.RUNNING)
    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.return_value = fake_run
    _fail_run(mock_db, fake_run, "Simulated DB failure", stage="DISCOVERY")
    mock_db.rollback.assert_called_once()
    assert fake_run.status == AgentRunStatus.FAILED
    assert fake_run.error_summary == "Simulated DB failure"


@pytest.mark.asyncio
async def test_wave_progress_callback_and_mid_wave_stop(db_session, test_user):
    import uuid as _uuid
    from datetime import datetime, timezone
    from unittest.mock import AsyncMock, MagicMock, patch
    from backend.app.models.job import JobSource
    from backend.app.models.user_profile import JobPreference
    from backend.app.adapters.sources.base import JobPayload
    from backend.app.services.job_service import discover_and_ingest_concurrent

    test_user.skills = ["Python", "FastAPI"]
    pref = JobPreference(
        user_profile_id=test_user.id,
        target_roles=["Python Developer"],
        target_countries=["Remote"],
        work_modes=["remote"],
        experience_levels=["junior"],
        min_match_score=65,
    )
    src1 = JobSource(id=_uuid.uuid4(), name="JSearch", code="jsearch", adapter_class="JSearchAdapter", is_enabled=True)
    src2 = JobSource(id=_uuid.uuid4(), name="Remotive", code="remotive", adapter_class="RemotiveAdapter", is_enabled=True)
    db_session.add_all([pref, src1, src2])
    db_session.commit()

    w1_job = JobPayload(
        external_id="wp-1",
        title="Python Developer",
        company_name="WaveOne Co",
        description="Python FastAPI backend",
        location="Remote",
        is_remote=True,
        skills_required=["Python", "FastAPI"],
        application_url="https://careers.waveone.io/jobs/1",
        canonical_url="https://careers.waveone.io/jobs/1",
        posted_at=datetime.now(timezone.utc),
    )
    mock_w1 = MagicMock()
    mock_w1.fetch_jobs = AsyncMock(return_value=[w1_job])
    mock_w2 = MagicMock()
    mock_w2.fetch_jobs = AsyncMock(return_value=[])

    progress_events = []
    stop_flag = {"halt": False}

    def _on_progress(wave_idx, total_waves, wave_fetched, qualified_total):
        progress_events.append((wave_idx, total_waves, wave_fetched, qualified_total))
        stop_flag["halt"] = True  # Trigger Stop right after Wave 1 completes

    with patch(
        "backend.app.services.job_service.get_source_adapter",
        side_effect=lambda code, config=None: mock_w1 if code == "jsearch" else mock_w2,
    ):
        total_fetched, new_count, _, _ = await discover_and_ingest_concurrent(
            db=db_session,
            sources=[src1, src2],
            search_terms=["Python Developer"],
            locations=["Remote"],
            user=test_user,
            pref=pref,
            planned_waves=[[(src1, "Python Developer", "Remote")], [(src2, "Python Developer", "Remote")]],
            max_qualified_limit=25,
            on_wave_progress=_on_progress,
            should_stop=lambda: stop_flag["halt"],
        )

    assert total_fetched == 1
    assert new_count == 1
    assert progress_events == [(1, 2, 1, 1)]
    mock_w2.fetch_jobs.assert_not_called()
