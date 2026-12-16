import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
import httpx
from backend.app.core.config import settings
from backend.app.adapters.sources.base import (
    JobSourceAdapter,
    JobPayload,
    normalize_url,
    is_valid_external_job_url,
    resolve_country_code,
    parse_posted_at,
)

logger = logging.getLogger(__name__)


def _map_jsearch_date_posted(days: Optional[int]) -> str:
    if not days or days <= 0:
        return "all"
    if days <= 1:
        return "today"
    if days <= 3:
        return "3days"
    if days <= 7:
        return "week"
    return "month"


def _map_jsearch_job_requirements(experience_levels: Optional[List[str]]) -> Optional[str]:
    """Map candidate experience tiers to JSearch official job_requirements filter."""
    levels = {str(lvl).strip().lower() for lvl in (experience_levels or []) if lvl}
    if not levels:
        return None
    reqs: List[str] = []
    if levels & {"fresher", "intern", "trainee"}:
        reqs.append("no_experience")
    if levels & {"junior", "fresher"}:
        reqs.append("under_3_years_experience")
    if (levels & {"mid", "senior", "lead"}) and not (levels & {"fresher", "junior"}):
        reqs.append("more_than_3_years_experience")
    return ",".join(dict.fromkeys(reqs)) if reqs else None


class JSearchAdapter(JobSourceAdapter):
    """
    Adapter for OpenWeb Ninja JSearch API (RapidAPI).
    Aggregates real-time jobs from LinkedIn, Indeed, Glassdoor & Google for Jobs
    across India and global markets with verified employer apply URLs.
    """

    BASE_URL = "https://jsearch.p.rapidapi.com/search-v2"
    LEGACY_URL = "https://jsearch.p.rapidapi.com/search"

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.api_key = cfg.get("api_key") or settings.JSEARCH_RAPIDAPI_KEY

    @property
    def source_code(self) -> str:
        return "jsearch"

    async def fetch_jobs(
        self,
        search_term: str = "Python Developer",
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        if not self.api_key:
            logger.info("JSEARCH_RAPIDAPI_KEY not configured; skipping JSearch fetch.")
            return []

        loc_clean = (location or "").strip()
        is_remote_loc = loc_clean.lower() in ("remote", "worldwide", "anywhere", "all", "")
        query_str = search_term.strip() if is_remote_loc else f"{search_term.strip()} in {loc_clean}"

        params: Dict[str, Any] = {
            "query": query_str,
            "page": str(page),
            "num_pages": "5",
            "country": resolve_country_code(loc_clean, default="in"),
            "date_posted": _map_jsearch_date_posted(posted_within_days),
        }
        if remote_only or loc_clean.lower() == "remote":
            params["work_from_home"] = "true"
        # Note: Do not pass `job_requirements` to JSearch — most Indian job posts
        # omit Google's structured tag, returning 0 results. Gate 2 checks seniority locally.

        headers = {
            "X-RapidAPI-Key": self.api_key,
            "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
        }

        jobs: List[JobPayload] = []
        self.last_raw_count = 0
        self.last_filter_breakdown = {}
        dropped_invalid = 0
        try:
            async with httpx.AsyncClient(timeout=50.0) as client:
                response = await client.get(self.BASE_URL, params=params, headers=headers)
                if response.status_code == 404:
                    response = await client.get(self.LEGACY_URL, params=params, headers=headers)
                if response.status_code != 200:
                    logger.warning(f"JSearch API returned HTTP {response.status_code}: {response.text[:200]}")
                    return []

                data = response.json()
                raw_data = data.get("data")
                if isinstance(raw_data, dict):
                    items_list = raw_data.get("jobs") or []
                elif isinstance(raw_data, list):
                    items_list = raw_data
                else:
                    items_list = []

                self.last_raw_count = len(items_list)
                dropped_invalid = 0
                for item in items_list:
                    title = str(item.get("job_title") or "").strip()
                    job_url = str(item.get("job_apply_link") or "").strip()
                    if not title or not is_valid_external_job_url(job_url):
                        dropped_invalid += 1
                        continue

                    city = item.get("job_city") or ""
                    state = item.get("job_state") or ""
                    country = item.get("job_country") or ""
                    loc_parts = [p for p in (city, state, country) if p]
                    is_remote = bool(item.get("job_is_remote", False))
                    raw_job_loc = str(item.get("job_location") or "").strip()
                    if raw_job_loc:
                        job_location = raw_job_loc
                    elif loc_parts:
                        job_location = ", ".join(loc_parts)
                    else:
                        # Never invent a query location fallback for onsite jobs with missing location metadata
                        job_location = "Remote" if is_remote else ""

                    posted_at = parse_posted_at(item.get("job_posted_at_datetime_utc"))

                    sal_min = item.get("job_min_salary")
                    sal_max = item.get("job_max_salary")
                    skills = item.get("job_required_skills") or []
                    if not isinstance(skills, list):
                        skills = []

                    req_exp = item.get("job_required_experience") or {}
                    exp_months = req_exp.get("required_experience_in_months") if isinstance(req_exp, dict) else None
                    no_exp_req = bool(req_exp.get("no_experience_required")) if isinstance(req_exp, dict) else False
                    exp_level_str: Optional[str] = None
                    if no_exp_req:
                        exp_level_str = "fresher"
                    elif isinstance(exp_months, (int, float)) and exp_months > 0:
                        if exp_months <= 12:
                            exp_level_str = "junior"
                        elif exp_months <= 48:
                            exp_level_str = "mid"
                        else:
                            exp_level_str = "senior"

                    emp_type = item.get("job_employment_type")
                    if not emp_type and isinstance(item.get("job_employment_types"), list) and item["job_employment_types"]:
                        emp_type = item["job_employment_types"][0]

                    jobs.append(
                        JobPayload(
                            external_id=str(item.get("job_id") or hash(job_url)),
                            title=title,
                            company_name=str(item.get("employer_name") or "Unknown Company").strip(),
                            description=str(item.get("job_description") or f"{title} listing").strip(),
                            location="Remote" if (is_remote and not loc_parts and not raw_job_loc) else job_location,
                            is_remote=is_remote,
                            application_url=job_url,
                            canonical_url=normalize_url(job_url),
                            employment_type=str(emp_type or "Full-time"),
                            experience_level=exp_level_str,
                            salary_min=int(sal_min) if isinstance(sal_min, (int, float)) and sal_min > 0 else None,
                            salary_max=int(sal_max) if isinstance(sal_max, (int, float)) and sal_max > 0 else None,
                            currency=str(item.get("job_salary_currency") or "INR"),
                            skills_required=[str(s) for s in skills if s],
                            posted_at=posted_at,
                            raw_payload={
                                "publisher": item.get("job_publisher"),
                                "highlights": item.get("job_highlights"),
                                "required_experience_in_months": exp_months,
                            },
                        )
                    )
        except Exception as e:
            logger.error(f"Error fetching jobs from JSearch API: {e}")

        if dropped_invalid > 0:
            self.last_filter_breakdown["other_gate"] = dropped_invalid
        return jobs
