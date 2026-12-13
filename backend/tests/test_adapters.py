import pytest
from unittest.mock import patch, AsyncMock
from backend.app.adapters.sources.base import normalize_url
from backend.app.adapters.sources.mock_portal import MockPortalAdapter
from backend.app.adapters.sources.arbeitnow import ArbeitnowAdapter, strip_html
from backend.app.adapters.sources.adzuna import AdzunaAdapter
from backend.app.adapters.sources import get_source_adapter


def test_normalize_url_strips_tracking_params():
    dirty_url = "https://example.com/jobs/123/?utm_source=linkedin&utm_medium=cpc&ref=partner#section"
    expected = "https://example.com/jobs/123"
    assert normalize_url(dirty_url) == expected


def test_normalize_url_preserves_legitimate_params():
    url = "https://example.com/apply?id=456&role=developer&utm_campaign=winter"
    clean = normalize_url(url)
    assert "id=456" in clean
    assert "role=developer" in clean
    assert "utm_campaign" not in clean


def test_strip_html():
    raw_html = "<p>Join our team as a <b>Python Engineer</b>!</p><br/><ul><li>Remote</li></ul>"
    clean = strip_html(raw_html)
    assert clean == "Join our team as a Python Engineer ! Remote"


@pytest.mark.asyncio
async def test_mock_portal_adapter():
    adapter = MockPortalAdapter()
    assert adapter.source_code == "mock_portal"

    jobs = await adapter.fetch_jobs(search_term="Python")
    assert len(jobs) >= 1
    assert any("Python" in j.title for j in jobs)

    # Filter with non-matching search term
    no_jobs = await adapter.fetch_jobs(search_term="RustBlockchainExpert999")
    assert len(no_jobs) == 0


@pytest.mark.asyncio
async def test_arbeitnow_adapter_mocked():
    adapter = ArbeitnowAdapter()
    assert adapter.source_code == "arbeitnow"

    mock_api_response = {
        "data": [
            {
                "slug": "senior-python-dev-123",
                "company_name": "Arbeit Co",
                "title": "Senior Python Developer",
                "description": "<p>Build scalable backend systems with FastAPI and Postgres.</p>",
                "remote": True,
                "url": "https://www.arbeitnow.com/jobs/companies/arbeit-co/senior-python-dev-123",
                "tags": ["Python", "FastAPI", "PostgreSQL"],
                "location": "Berlin, Germany",
                "created_at": 1731800000,
            }
        ]
    }

    from unittest.mock import MagicMock
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = mock_api_response
        mock_get.return_value = mock_response

        jobs = await adapter.fetch_jobs(search_term="Python")
        assert len(jobs) == 1
        assert jobs[0].company_name == "Arbeit Co"
        assert jobs[0].is_remote is True
        assert "FastAPI" in jobs[0].skills_required


@pytest.mark.asyncio
async def test_adzuna_adapter_unconfigured():
    adapter = AdzunaAdapter(config={"app_id": "", "app_key": ""})
    jobs = await adapter.fetch_jobs(search_term="Python")
    assert jobs == []


def test_adapter_registry():
    arbeitnow = get_source_adapter("arbeitnow")
    assert isinstance(arbeitnow, ArbeitnowAdapter)

    jsearch = get_source_adapter("jsearch")
    assert jsearch.source_code == "jsearch"

    serpapi = get_source_adapter("serpapi")
    assert serpapi.source_code == "serpapi"

    mock_portal = get_source_adapter("mock_portal")
    assert isinstance(mock_portal, MockPortalAdapter)

    with pytest.raises(ValueError):
        get_source_adapter("unsupported_source_xyz")


@pytest.mark.asyncio
async def test_jsearch_adapter_mocked():
    from unittest.mock import MagicMock
    adapter = get_source_adapter("jsearch", config={"api_key": "test-rapid-key"})
    mock_payload = {
        "data": [
            {
                "job_id": "js-101",
                "job_title": "Python Backend Developer",
                "employer_name": "Kochi Tech Pvt Ltd",
                "job_description": "Build FastAPI services in Kochi.",
                "job_apply_link": "https://careers.kochitech.in/jobs/python-dev",
                "job_city": "Kochi",
                "job_state": "Kerala",
                "job_country": "IN",
                "job_is_remote": False,
                "job_employment_type": "FULLTIME",
                "job_posted_at_datetime_utc": "2026-12-12T10:00:00Z",
                "job_required_skills": ["Python", "FastAPI", "PostgreSQL"],
            }
        ]
    }
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = mock_payload
        mock_get.return_value = resp

        jobs = await adapter.fetch_jobs(
            search_term="Python Backend Developer",
            location="Kochi",
            posted_within_days=7,
            remote_only=False,
            experience_levels=["fresher", "junior"],
        )
        assert len(jobs) == 1
        assert jobs[0].company_name == "Kochi Tech Pvt Ltd"
        assert "Kochi" in jobs[0].location
        assert jobs[0].application_url == "https://careers.kochitech.in/jobs/python-dev"
        call_params = mock_get.call_args.kwargs["params"]
        assert call_params["country"] == "in"
        assert call_params["date_posted"] == "week"
        assert "job_requirements" not in call_params


@pytest.mark.asyncio
async def test_serpapi_adapter_mocked():
    from unittest.mock import MagicMock
    adapter = get_source_adapter("serpapi", config={"api_key": "test-serp-key"})
    mock_payload = {
        "jobs_results": [
            {
                "job_id": "serp-202",
                "title": "Data Analyst",
                "company_name": "InfoPark Analytics",
                "location": "Kochi, Kerala, India",
                "description": "SQL, Power BI, Python data analysis.",
                "apply_options": [{"title": "Apply on Company Site", "link": "https://infoparkanalytics.in/careers/data-analyst"}],
                "detected_extensions": {"posted_at": "2 days ago", "schedule_type": "Full-time", "work_from_home": False},
            }
        ]
    }
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = mock_payload
        mock_get.return_value = resp

        jobs = await adapter.fetch_jobs(search_term="Data Analyst", location="Kochi", posted_within_days=7)
        assert len(jobs) == 1
        assert jobs[0].title == "Data Analyst"
        assert jobs[0].application_url == "https://infoparkanalytics.in/careers/data-analyst"
        assert jobs[0].posted_at is not None


@pytest.mark.asyncio
async def test_jsearch_adapter_v2_nested_jobs_payload():
    from unittest.mock import MagicMock
    adapter = get_source_adapter("jsearch", config={"api_key": "test-rapid-v2"})
    mock_payload = {
        "status": "OK",
        "data": {
            "jobs": [
                {
                    "job_id": "js-v2-101",
                    "job_title": "Junior Python Developer",
                    "employer_name": "PriceSenz",
                    "job_description": "Python FastAPI developer in Kochi.",
                    "job_apply_link": "https://in.linkedin.com/jobs/view/junior-python-developer-1",
                    "job_location": "Kochi, Keralam, India",
                    "job_is_remote": False,
                    "job_employment_types": ["FULLTIME"],
                    "job_posted_at_datetime_utc": "2026-12-12T10:00:00Z",
                }
            ],
            "cursor": "abc123",
        },
    }
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = mock_payload
        mock_get.return_value = resp

        jobs = await adapter.fetch_jobs(search_term="Python Developer", location="Kochi", posted_within_days=7)
        assert len(jobs) == 1
        assert jobs[0].title == "Junior Python Developer"
        assert jobs[0].company_name == "PriceSenz"
        assert jobs[0].location == "Kochi, Keralam, India"
        assert jobs[0].employment_type == "FULLTIME"
