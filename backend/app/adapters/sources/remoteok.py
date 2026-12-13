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
    ) -> List[JobPayload]:
        jobs: List[JobPayload] = []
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

                for item in raw_items:
                    if not isinstance(item, dict) or not item.get("position"):
                        continue

                    title = str(item.get("position") or "").strip()
                    job_url = str(item.get("apply_url") or item.get("url") or "").strip()
                    if not title or not is_valid_external_job_url(job_url):
                        continue

                    tags = item.get("tags") or []
                    if not isinstance(tags, list):
                        tags = []
                    clean_desc = strip_html(item.get("description", ""))
                    req_loc = str(item.get("location") or "Worldwide (Remote)").strip() or "Worldwide (Remote)"

                    if search_term:
                        content = f"{title} {' '.join(str(t) for t in tags)} {clean_desc[:1000]}".lower()
                        if not matches_search_query(content, search_term):
                            continue

                    if location and location.lower() not in ("remote", "worldwide", "anywhere", "all"):
                        loc_lower = location.lower()
                        req_lower = req_loc.lower()
                        is_global = any(g in req_lower for g in ("worldwide", "anywhere", "global", "remote"))
                        if not is_global and loc_lower not in req_lower:
                            continue

                    posted_at = None
                    if item.get("epoch"):
                        try:
                            posted_at = datetime.fromtimestamp(int(item["epoch"]), tz=timezone.utc)
                        except Exception:
                            pass
                    elif item.get("date"):
                        try:
                            posted_at = datetime.fromisoformat(str(item["date"]).replace("Z", "+00:00"))
                        except Exception:
                            pass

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

        return jobs
