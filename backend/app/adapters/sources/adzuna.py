import os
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


class AdzunaAdapter(JobSourceAdapter):
    """
    Adapter for the official Adzuna Jobs Search API.
    Supports multi-country searches (in, gb, us, ae, sg, etc.) and date freshness.
    """

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.app_id = cfg.get("app_id") or settings.ADZUNA_APP_ID or os.getenv("ADZUNA_APP_ID", "")
        self.app_key = cfg.get("app_key") or settings.ADZUNA_APP_KEY or os.getenv("ADZUNA_APP_KEY", "")
        self.country = cfg.get("country") or settings.ADZUNA_COUNTRY or os.getenv("ADZUNA_COUNTRY", "in")

    @property
    def source_code(self) -> str:
        return "adzuna"

    async def fetch_jobs(
        self,
        search_term: str = "Python",
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        if not self.app_id or not self.app_key:
            logger.info("Adzuna API credentials not configured; skipping external fetch.")
            return []

        country_code = resolve_country_code(location, default=self.country.lower())
        url = f"https://api.adzuna.com/v1/api/jobs/{country_code}/search/{page}"
        params: Dict[str, Any] = {
            "app_id": self.app_id,
            "app_key": self.app_key,
            "what": f"remote {search_term}" if remote_only else search_term,
            "results_per_page": 30,
            "content-type": "application/json",
        }
        if location and location.lower() not in ("remote", "worldwide", "anywhere", "all"):
            params["where"] = location
        if posted_within_days and posted_within_days > 0:
            params["max_days_old"] = posted_within_days

        jobs: List[JobPayload] = []
        self.last_raw_count = 0
        self.last_filter_breakdown = {}
        dropped_invalid = 0

        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                response = await client.get(url, params=params)
                if response.status_code != 200:
                    logger.warning(
                        f"Adzuna API returned HTTP {response.status_code}: {response.text[:200]}"
                    )
                    return []

                data = response.json()
                results = data.get("results", [])
                self.last_raw_count = len(results)

                for item in results:
                    external_id = str(item.get("id", ""))
                    title = item.get("title", "")
                    company_info = item.get("company", {})
                    company_name = company_info.get("display_name", "Unknown Company")
                    description = item.get("description", "")
                    redirect_url = item.get("redirect_url", "")
                    if not title or not is_valid_external_job_url(redirect_url):
                        dropped_invalid += 1
                        continue
                    
                    loc_info = item.get("location", {})
                    area = loc_info.get("display_name", "Unknown")
                    is_remote = "remote" in title.lower() or "remote" in description.lower() or "remote" in area.lower()

                    salary_min = item.get("salary_min")
                    salary_max = item.get("salary_max")
                    posted_at = parse_posted_at(item.get("created"))

                    payload = JobPayload(
                        external_id=external_id,
                        title=title,
                        company_name=company_name,
                        description=description,
                        location=area,
                        is_remote=is_remote,
                        application_url=redirect_url,
                        canonical_url=normalize_url(redirect_url),
                        employment_type=item.get("contract_time"),
                        experience_level=None,
                        salary_min=int(salary_min) if salary_min else None,
                        salary_max=int(salary_max) if salary_max else None,
                        currency="INR" if country_code == "in" else "USD",
                        skills_required=[],
                        posted_at=posted_at,
                        raw_payload=item,
                    )
                    jobs.append(payload)

        except Exception as e:
            logger.error(f"Error fetching jobs from Adzuna: {e}")

        if dropped_invalid > 0:
            self.last_filter_breakdown["other_gate"] = dropped_invalid
        return jobs
