import io
import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch


@pytest.mark.asyncio
async def test_upload_resume_unauthorized(async_client: AsyncClient):
    response = await async_client.post("/api/v1/resumes")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_upload_resume_invalid_extension(async_client: AsyncClient, auth_headers: dict):
    file_content = b"fake binary content"
    files = {"file": ("test.exe", file_content, "application/octet-stream")}
    response = await async_client.post("/api/v1/resumes", headers=auth_headers, files=files)
    assert response.status_code == 400
    assert "Unsupported file format" in response.json()["detail"]


@pytest.mark.asyncio
async def test_upload_resume_empty_file(async_client: AsyncClient, auth_headers: dict):
    files = {"file": ("empty.txt", b"", "text/plain")}
    response = await async_client.post("/api/v1/resumes", headers=auth_headers, files=files)
    assert response.status_code == 400
    assert "empty" in response.json()["detail"]


@pytest.mark.asyncio
async def test_upload_and_parse_resume_success(async_client: AsyncClient, auth_headers: dict):
    mock_facts = {
        "status": "pending_review",
        "extracted_skills": ["Python", "FastAPI", "PostgreSQL"],
        "extracted_education": [
            {"institution": "XYZ Institute", "degree": "B.Tech Computer Science", "graduation_year": 2024}
        ],
        "extracted_experience": [
            {"company": "Tech Corp", "title": "Junior Python Dev", "start_date": "2024-01", "end_date": "Present", "description": "Backend API development"}
        ],
    }

    cv_text = b"Jane Doe\nSkills: Python, FastAPI, PostgreSQL\nEducation: B.Tech CS 2024"
    files = {"file": ("resume.txt", cv_text, "text/plain")}

    with patch("backend.app.services.resume_service.extract_facts_with_llm", new=AsyncMock(return_value=mock_facts)):
        response = await async_client.post("/api/v1/resumes", headers=auth_headers, files=files)
        assert response.status_code == 201
        data = response.json()
        assert data["file_name"] == "resume.txt"
        assert data["file_type"] == "txt"
        assert data["parsed_facts"]["status"] == "pending_review"
        assert "Python" in data["parsed_facts"]["extracted_skills"]
        resume_id = data["id"]

        # Test GET /api/v1/resumes
        list_resp = await async_client.get("/api/v1/resumes", headers=auth_headers)
        assert list_resp.status_code == 200
        assert len(list_resp.json()) >= 1

        # Test GET /api/v1/resumes/{id}
        detail_resp = await async_client.get(f"/api/v1/resumes/{resume_id}", headers=auth_headers)
        assert detail_resp.status_code == 200
        assert detail_resp.json()["id"] == resume_id

        # Test PUT /api/v1/resumes/{id}/confirm (Zero-Hallucination Gate)
        confirm_payload = {
            "confirmed_skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
            "confirmed_education": [
                {"institution": "XYZ Institute", "degree": "B.Tech Computer Science", "graduation_year": 2024}
            ],
            "confirmed_experience": [
                {"company": "Tech Corp", "title": "Junior Python Dev", "start_date": "2024-01", "end_date": "Present", "description": "Backend API development"}
            ],
        }
        confirm_resp = await async_client.put(
            f"/api/v1/resumes/{resume_id}/confirm",
            headers=auth_headers,
            json=confirm_payload,
        )
        assert confirm_resp.status_code == 200
        assert confirm_resp.json()["status"] == "confirmed"
        assert confirm_resp.json()["profile_updated"] is True

        # Verify candidate profile now reflects confirmed skills
        profile_resp = await async_client.get("/api/v1/profile", headers=auth_headers)
        assert profile_resp.status_code == 200
        assert "Docker" in profile_resp.json()["skills"]

        # Test DELETE /api/v1/resumes/{id}
        del_resp = await async_client.delete(f"/api/v1/resumes/{resume_id}", headers=auth_headers)
        assert del_resp.status_code == 204

        # Confirm deleted
        get_again = await async_client.get(f"/api/v1/resumes/{resume_id}", headers=auth_headers)
        assert get_again.status_code == 404


@pytest.mark.asyncio
async def test_activate_older_resume_syncs_profile_and_marks_active(async_client: AsyncClient, auth_headers: dict):
    cv1_facts = {
        "status": "pending_review",
        "full_name": "Alpha Candidate",
        "extracted_skills": ["Python", "Django"],
        "extracted_education": [{"institution": "CUSAT", "degree": "MCA"}],
        "extracted_experience": [{"company": "AlphaTech", "title": "Python Dev"}],
    }
    cv2_facts = {
        "status": "pending_review",
        "full_name": "Beta Candidate",
        "extracted_skills": ["React", "Node.js"],
        "extracted_education": [{"institution": "NIT", "degree": "B.Tech"}],
        "extracted_experience": [{"company": "BetaSoft", "title": "Frontend Dev"}],
    }

    with patch("backend.app.services.resume_service.extract_facts_with_llm", new=AsyncMock(return_value=cv1_facts)):
        r1 = await async_client.post(
            "/api/v1/resumes",
            headers=auth_headers,
            files={"file": ("cv1.txt", b"Python Django CV", "text/plain")},
        )
        assert r1.status_code == 201
        cv1_id = r1.json()["id"]

    with patch("backend.app.services.resume_service.extract_facts_with_llm", new=AsyncMock(return_value=cv2_facts)):
        r2 = await async_client.post(
            "/api/v1/resumes",
            headers=auth_headers,
            files={"file": ("cv2.txt", b"React Node CV", "text/plain")},
        )
        assert r2.status_code == 201
        cv2_id = r2.json()["id"]

    # Switch back to old CV1 via activate endpoint
    act = await async_client.post(f"/api/v1/resumes/{cv1_id}/activate", headers=auth_headers)
    assert act.status_code == 200
    assert act.json()["parsed_facts"]["is_active"] is True
    assert act.json()["parsed_facts"]["status"] == "confirmed"

    # Verify profile now reflects CV1 again
    profile_resp = await async_client.get("/api/v1/profile", headers=auth_headers)
    assert profile_resp.status_code == 200
    prof = profile_resp.json()
    assert prof["full_name"] == "Alpha Candidate"
    assert prof["skills"] == ["Python", "Django"]
    assert prof["experience"][0]["company"] == "AlphaTech"

    # Verify CV2 was marked inactive
    list_resp = await async_client.get("/api/v1/resumes", headers=auth_headers)
    by_id = {item["id"]: item for item in list_resp.json()}
    assert by_id[cv1_id]["parsed_facts"]["is_active"] is True
    assert by_id[cv2_id]["parsed_facts"]["is_active"] is False
