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
        params = {"limit": 50}
        if search_term and search_term.strip():
            params["search"] = search_term.strip()

        jobs: List[JobPayload] = []
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                response = await client.get(self.BASE_URL, params=params)
                if response.status_code != 200:
                    logger.warning(f"Remotive API returned HTTP {response.status_code}")
                    return []

                data = response.json()
                raw_items = data.get("jobs", [])

                for item in raw_items:
                    title = str(item.get("title") or "").strip()
                    job_url = str(item.get("url") or "").strip()
                    if not title or not is_valid_external_job_url(job_url):
                        continue

                    tags = item.get("tags") or []
                    if not isinstance(tags, list):
                        tags = []
                    clean_desc = strip_html(item.get("description", ""))
                    req_loc = str(item.get("candidate_required_location") or "Worldwide (Remote)").strip()

                    if search_term:
                        content = f"{title} {' '.join(str(t) for t in tags)} {clean_desc[:1000]}".lower()
                        if not matches_search_query(content, search_term):
                            continue

                    if not location_matches_remote_pool(location, req_loc):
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

        return jobs
