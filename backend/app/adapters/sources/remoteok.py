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


class RemoteOKAdapter(JobSourceAdapter):
    """
    Adapter for the official RemoteOK Public JSON API.
    Returns genuine remote software, data, design, and business roles.
    """

    BASE_URL = "https://remoteok.com/api"

    @property
    def source_code(self) -> str:
        return "remoteok"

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
        headers = {"User-Agent": "JobPilot-AI/2.0 (https://jobpilot-ai.abdulrasheedyp.site)"}

        try:
            async with httpx.AsyncClient(timeout=15.0, headers=headers) as client:
                response = await client.get(self.BASE_URL)
                if response.status_code != 200:
                    logger.warning(f"RemoteOK API returned HTTP {response.status_code}")
                    return []

                raw_items = response.json()
                if not isinstance(raw_items, list):
                    return []

                job_rows = [it for it in raw_items if isinstance(it, dict) and it.get("position")]
                self.last_raw_count = len(job_rows)

                for item in job_rows:
                    title = str(item.get("position") or "").strip()
                    job_url = str(item.get("apply_url") or item.get("url") or "").strip()
                    if not title or not is_valid_external_job_url(job_url):
                        dropped_url += 1
                        continue

                    tags = item.get("tags") or []
                    if not isinstance(tags, list):
                        tags = []
                    clean_desc = strip_html(item.get("description", ""))
                    req_loc = str(item.get("location") or "Worldwide (Remote)").strip() or "Worldwide (Remote)"

                    if search_term:
                        content = f"{title} {' '.join(str(t) for t in tags)} {clean_desc[:1000]}".lower()
                        if not matches_search_query(content, search_term):
                            dropped_role += 1
                            continue

                    if not location_matches_remote_pool(location, req_loc):
                        dropped_loc += 1
                        continue

                    posted_at = parse_posted_at(item.get("epoch") or item.get("date"))

                    sal_min = item.get("salary_min")
                    sal_max = item.get("salary_max")

                    jobs.append(
                        JobPayload(
                            external_id=str(item.get("id") or hash(job_url)),
                            title=title,
                            company_name=str(item.get("company") or "Unknown Company").strip(),
                            description=clean_desc or f"{title} - Remote opportunity.",
                            location=req_loc,
                            is_remote=True,
                            application_url=job_url,
                            canonical_url=normalize_url(job_url),
                            employment_type="Full-time",
                            salary_min=int(sal_min) if isinstance(sal_min, (int, float)) and sal_min > 0 else None,
                            salary_max=int(sal_max) if isinstance(sal_max, (int, float)) and sal_max > 0 else None,
                            currency="USD",
                            skills_required=[str(t) for t in tags if t],
                            posted_at=posted_at,
                            raw_payload=item,
                        )
                    )
                    if len(jobs) >= 25:
                        break
        except Exception as e:
            logger.error(f"Error fetching jobs from RemoteOK: {e}")

        if dropped_role > 0:
            self.last_filter_breakdown["role_mismatch"] = dropped_role
        if dropped_loc > 0:
            self.last_filter_breakdown["location_or_work_mode"] = dropped_loc
        if dropped_url > 0:
            self.last_filter_breakdown["other_gate"] = dropped_url
        return jobs
