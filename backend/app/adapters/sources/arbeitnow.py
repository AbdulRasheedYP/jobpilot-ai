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


class ArbeitnowAdapter(JobSourceAdapter):
    """
    Adapter for the official Arbeitnow Job Board API.
    Provides free, permitted access to European & Remote developer roles.
    """

    BASE_URL = "https://www.arbeitnow.com/api/job-board-api"

    @property
    def source_code(self) -> str:
        return "arbeitnow"

    async def fetch_jobs(
        self,
        search_term: str = "Python",
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        jobs: List[JobPayload] = []
        self.last_raw_count = 0
        self.last_filter_breakdown = {}
        dropped_url = 0
        dropped_role = 0
        dropped_loc = 0
        seen_ids = set()
        pages_to_fetch = [1, 2] if page == 1 else [page]

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                for current_page in pages_to_fetch:
                    response = await client.get(self.BASE_URL, params={"page": current_page})
                    if response.status_code != 200:
                        logger.warning(
                            f"Arbeitnow API returned HTTP {response.status_code}: {response.text[:200]}"
                        )
                        continue

                    data = response.json()
                    raw_items = data.get("data", [])
                    self.last_raw_count += len(raw_items)

                    for item in raw_items:
                        title = item.get("title", "")
                        tags = item.get("tags", [])
                        description_html = item.get("description", "")
                        clean_desc = strip_html(description_html)
                        job_url = item.get("url", "")
                        if not title or not is_valid_external_job_url(job_url):
                            dropped_url += 1
                            continue

                        ext_id = item.get("slug") or str(hash(job_url))
                        if ext_id in seen_ids:
                            self.last_raw_count = max(0, self.last_raw_count - 1)
                            continue
                        seen_ids.add(ext_id)

                        is_remote = bool(item.get("remote", False))
                        if remote_only and not is_remote:
                            dropped_loc += 1
                            continue
                        job_location = item.get("location", "Remote" if is_remote else "Unknown")

                        content_to_match = f"{title} {' '.join(tags)} {clean_desc[:1000]}".lower()
                        if search_term and not matches_search_query(content_to_match, search_term):
                            dropped_role += 1
                            continue

                        if not location_matches_remote_pool(location, job_location, is_remote=is_remote):
                            dropped_loc += 1
                            continue

                        posted_at = parse_posted_at(item.get("created_at"))

                        jobs.append(
                            JobPayload(
                                external_id=item.get("slug") or str(hash(job_url)),
                                title=title,
                                company_name=item.get("company_name", "Unknown Company"),
                                description=clean_desc,
                                location=job_location,
                                is_remote=is_remote,
                                application_url=job_url,
                                canonical_url=normalize_url(job_url),
                                employment_type="Full-time",
                                experience_level=None,
                                skills_required=tags,
                                posted_at=posted_at,
                                raw_payload=item,
                            )
                        )

        except Exception as e:
            logger.error(f"Error fetching jobs from Arbeitnow: {e}")

        if dropped_role > 0:
            self.last_filter_breakdown["role_mismatch"] = dropped_role
        if dropped_loc > 0:
            self.last_filter_breakdown["location_or_work_mode"] = dropped_loc
        if dropped_url > 0:
            self.last_filter_breakdown["other_gate"] = dropped_url
        return jobs
