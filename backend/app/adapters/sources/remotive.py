import logging
from datetime import datetime, timezone
from typing import Optional, List
import httpx
from backend.app.adapters.sources.base import (
    JobSourceAdapter,
    JobPayload,
    normalize_url,
    strip_html,
    is_valid_external_job_url,
    matches_search_query,
    parse_posted_at,
    location_matches_remote_pool,
)

logger = logging.getLogger(__name__)


class RemotiveAdapter(JobSourceAdapter):
    """
    Adapter for the official Remotive Public Remote Jobs API.
    Returns genuine remote tech, data, design, marketing, and operations jobs.
    """

    BASE_URL = "https://remotive.com/api/remote-jobs"

    @property
    def source_code(self) -> str:
        return "remotive"

    async def fetch_jobs(
        self,
        search_term: str = "Python",
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        # Remotive's ?search= parameter does narrow phrase matching; extract core keyword for richer raw pool
        generic_tokens = {"fresher", "junior", "entry", "senior", "lead", "developer", "engineer", "intern", "trainee"}
        tokens = [t.strip() for t in (search_term or "").replace("-", " ").split() if len(t.strip()) >= 2]
        core_tokens = [t for t in tokens if t.lower() not in generic_tokens]
        api_keyword = core_tokens[0] if core_tokens else (search_term or "").strip()

        params = {"limit": 50}
        if api_keyword:
            params["search"] = api_keyword

        jobs: List[JobPayload] = []
        self.last_raw_count = 0
        self.last_filter_breakdown = {}
        dropped_url = 0
        dropped_role = 0
        dropped_loc = 0
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                response = await client.get(self.BASE_URL, params=params)
                if response.status_code != 200:
                    logger.warning(f"Remotive API returned HTTP {response.status_code}")
                    return []

                data = response.json()
                raw_items = data.get("jobs", [])
                # Fallback to broader category feed if narrow keyword returned very few results
                if len(raw_items) < 5 and api_keyword:
                    broader = await client.get(self.BASE_URL, params={"limit": 50})
                    if broader.status_code == 200:
                        raw_items = broader.json().get("jobs", []) or raw_items

                self.last_raw_count = len(raw_items)

                for item in raw_items:
                    title = str(item.get("title") or "").strip()
                    job_url = str(item.get("url") or "").strip()
                    if not title or not is_valid_external_job_url(job_url):
                        dropped_url += 1
                        continue

                    tags = item.get("tags") or []
                    if not isinstance(tags, list):
                        tags = []
                    clean_desc = strip_html(item.get("description", ""))
                    req_loc = str(item.get("candidate_required_location") or "Worldwide (Remote)").strip()

                    if search_term:
                        content = f"{title} {' '.join(str(t) for t in tags)} {clean_desc[:1000]}".lower()
                        if not matches_search_query(content, search_term):
                            dropped_role += 1
                            continue

                    if not location_matches_remote_pool(location, req_loc):
                        dropped_loc += 1
                        continue

                    posted_at = parse_posted_at(item.get("publication_date"))

                    jobs.append(
                        JobPayload(
                            external_id=str(item.get("id") or hash(job_url)),
                            title=title,
                            company_name=str(item.get("company_name") or "Unknown Company").strip(),
                            description=clean_desc or f"{title} - Remote role.",
                            location=req_loc,
                            is_remote=True,
                            application_url=job_url,
                            canonical_url=normalize_url(job_url),
                            employment_type=str(item.get("job_type") or "Full-time"),
                            experience_level=None,
                            skills_required=[str(t) for t in tags if t],
                            posted_at=posted_at,
                            raw_payload=item,
                        )
                    )
        except Exception as e:
            logger.error(f"Error fetching jobs from Remotive: {e}")

        if dropped_role > 0:
            self.last_filter_breakdown["role_mismatch"] = dropped_role
        if dropped_loc > 0:
            self.last_filter_breakdown["location_or_work_mode"] = dropped_loc
        if dropped_url > 0:
            self.last_filter_breakdown["other_gate"] = dropped_url
        return jobs
