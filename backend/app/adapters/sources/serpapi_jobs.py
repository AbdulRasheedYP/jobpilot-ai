import re
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Dict, Any
import httpx
from backend.app.core.config import settings
from backend.app.adapters.sources.base import (
    JobSourceAdapter,
    JobPayload,
    normalize_url,
    is_valid_external_job_url,
    resolve_country_code,
)

logger = logging.getLogger(__name__)


def _map_serpapi_tbs(days: Optional[int]) -> Optional[str]:
    if not days or days <= 0:
        return None
    if days <= 1:
        return "qdr:d"
    if days <= 7:
        return "qdr:w"
    return "qdr:m"


def _parse_relative_posted_at(posted_str: str) -> Optional[datetime]:
    """Parse relative Google Jobs date strings like '2 days ago' or '5 hours ago'."""
    if not posted_str:
        return None
    s = posted_str.lower()
    now = datetime.now(timezone.utc)
    m = re.search(r"(\d+)\s+(hour|day|week|month)", s)
    if not m:
        return None
    val = int(m.group(1))
    unit = m.group(2)
    if unit == "hour":
        return now - timedelta(hours=val)
    if unit == "day":
        return now - timedelta(days=val)
    if unit == "week":
        return now - timedelta(weeks=val)
    if unit == "month":
        return now - timedelta(days=val * 30)
    return None


class SerpApiGoogleJobsAdapter(JobSourceAdapter):
    """
    Adapter for SerpApi Google Jobs Engine (https://serpapi.com/search.json?engine=google_jobs).
    Supports reliable India & international searches with direct apply_options links.
    """

    BASE_URL = "https://serpapi.com/search.json"

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.api_key = cfg.get("api_key") or settings.SERPAPI_API_KEY

    @property
    def source_code(self) -> str:
        return "serpapi"

    async def fetch_jobs(
        self,
        search_term: str = "Python Developer",
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
    ) -> List[JobPayload]:
        if not self.api_key:
            logger.info("SERPAPI_API_KEY not configured; skipping SerpApi Google Jobs fetch.")
            return []

        loc_clean = (location or "").strip()
        q_term = f"remote {search_term.strip()}" if (remote_only and "remote" not in search_term.lower()) else search_term.strip()

        params: Dict[str, Any] = {
            "engine": "google_jobs",
            "q": q_term,
            "gl": resolve_country_code(loc_clean, default="in"),
            "hl": "en",
            "api_key": self.api_key,
        }
        if loc_clean and loc_clean.lower() not in ("remote", "worldwide", "anywhere", "all"):
            params["location"] = loc_clean
        if remote_only or loc_clean.lower() == "remote":
            params["ltype"] = "1"
        tbs = _map_serpapi_tbs(posted_within_days)
        if tbs:
            params["tbs"] = tbs

        jobs: List[JobPayload] = []
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                response = await client.get(self.BASE_URL, params=params)
                if response.status_code != 200:
                    logger.warning(f"SerpApi Google Jobs returned HTTP {response.status_code}: {response.text[:200]}")
                    return []

                data = response.json()
                for item in data.get("jobs_results", []) or []:
                    title = str(item.get("title") or "").strip()
                    apply_options = item.get("apply_options") or []
                    job_url = ""
                    for opt in apply_options:
                        cand_url = str(opt.get("link") or "").strip()
                        if is_valid_external_job_url(cand_url):
                            job_url = cand_url
                            break
                    if not job_url:
                        share_link = str(item.get("share_link") or "").strip()
                        if is_valid_external_job_url(share_link):
                            job_url = share_link

                    if not title or not job_url:
                        continue

                    det_ext = item.get("detected_extensions") or {}
                    is_remote = bool(
                        det_ext.get("work_from_home")
                        or "remote" in str(item.get("location") or "").lower()
                        or "remote" in title.lower()
                    )
                    posted_at = _parse_relative_posted_at(str(det_ext.get("posted_at") or ""))

                    jobs.append(
                        JobPayload(
                            external_id=str(item.get("job_id") or hash(job_url)),
                            title=title,
                            company_name=str(item.get("company_name") or "Unknown Company").strip(),
                            description=str(item.get("description") or f"{title} via Google Jobs").strip(),
                            location=str(item.get("location") or loc_clean or "Remote").strip(),
                            is_remote=is_remote,
                            application_url=job_url,
                            canonical_url=normalize_url(job_url),
                            employment_type=str(det_ext.get("schedule_type") or "Full-time"),
                            skills_required=[],
                            posted_at=posted_at,
                            raw_payload={
                                "via": item.get("via"),
                                "detected_extensions": det_ext,
                            },
                        )
                    )
        except Exception as e:
            logger.error(f"Error fetching jobs from SerpApi Google Jobs: {e}")

        return jobs
