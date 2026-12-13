import re
import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional, List
from backend.app.adapters.sources.base import (
    JobSourceAdapter,
    JobPayload,
    normalize_url,
    is_valid_external_job_url,
    resolve_country_code,
)

logger = logging.getLogger(__name__)

INDEED_COUNTRY_NAMES = {
    "in": "india",
    "ae": "uae",
    "gb": "uk",
    "us": "usa",
    "ca": "canada",
    "au": "australia",
    "sg": "singapore",
    "de": "germany",
}


class LiveJobAggregatorAdapter(JobSourceAdapter):
    """
    Adapter for real-time live job discovery across Indeed and LinkedIn.
    Fetches genuine, active jobs without fabrication or mock data.
    """

    @property
    def source_code(self) -> str:
        return "live_aggregator"

    async def fetch_jobs(
        self,
        search_term: str = "Software Engineer",
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None,
            self._scrape_sync,
            search_term,
            location,
            posted_within_days,
            remote_only,
        )

    def _scrape_sync(
        self,
        search_term: str,
        location: Optional[str],
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        try:
            from jobspy import scrape_jobs
        except ImportError:
            logger.error("python-jobspy is not installed. Please install python-jobspy.")
            return []

        term_clean = re.sub(r"\(.*?\)|\[.*?\]", " ", search_term).strip()
        loc = location if location and "worldwide" not in location.lower() else "India"
        iso = resolve_country_code(loc, default="in")
        indeed_country = INDEED_COUNTRY_NAMES.get(iso, "india")
        hours_old = int(posted_within_days * 24) if posted_within_days and posted_within_days > 0 else None

        logger.info(f"Scraping live jobs for query: '{term_clean}', location: '{loc}' ({indeed_country})...")

        try:
            scrape_kwargs = {
                "site_name": ["indeed", "linkedin"],
                "search_term": term_clean,
                "location": loc,
                "results_wanted": 10,
                "country_indeed": indeed_country,
            }
            if hours_old:
                scrape_kwargs["hours_old"] = hours_old
            if remote_only:
                scrape_kwargs["is_remote"] = True

            df = scrape_jobs(**scrape_kwargs)
        except Exception as err:
            logger.error(f"Error scraping live jobs: {err}")
            return []

        if df is None or len(df) == 0:
            return []

        payloads: List[JobPayload] = []
        for _, row in df.iterrows():
            title = str(row.get("title") or "").strip()
            company = str(row.get("company") or "Unknown Company").strip()
            job_url = str(row.get("job_url") or "").strip()

            if not title or title.lower() == "nan" or not is_valid_external_job_url(job_url):
                continue

            site = str(row.get("site") or "job").lower()
            job_id = str(row.get("id") or abs(hash(job_url)))
            ext_id = f"{site}-{job_id}"

            posted_at = None
            date_val = row.get("date_posted")
            if date_val and str(date_val).lower() != "nan":
                try:
                    if isinstance(date_val, str):
                        posted_at = datetime.fromisoformat(date_val).replace(tzinfo=timezone.utc)
                    else:
                        posted_at = datetime.combine(date_val, datetime.min.time(), tzinfo=timezone.utc)
                except Exception:
                    posted_at = datetime.now(timezone.utc)

            desc = str(row.get("description") or "")
            if desc.lower() == "nan" or not desc.strip():
                desc = f"{title} at {company}. View full listing and apply directly at {job_url}"

            raw_skills = row.get("skills")
            skills = []
            if isinstance(raw_skills, list):
                skills = [str(s) for s in raw_skills]
            elif isinstance(raw_skills, str) and raw_skills.lower() != "nan":
                skills = [s.strip() for s in raw_skills.split(",") if s.strip()]

            # Salary extraction if present
            salary_min = None
            salary_max = None
            min_amt = row.get("min_amount")
            max_amt = row.get("max_amount")
            if min_amt and str(min_amt).lower() != "nan":
                try:
                    salary_min = int(float(min_amt))
                except Exception:
                    pass
            if max_amt and str(max_amt).lower() != "nan":
                try:
                    salary_max = int(float(max_amt))
                except Exception:
                    pass

            curr = str(row.get("currency") or "INR")
            if curr.lower() == "nan":
                curr = "INR"

            payload = JobPayload(
                external_id=ext_id,
                title=title,
                company_name=company,
                description=desc,
                location=str(row.get("location") or loc),
                is_remote=bool(row.get("is_remote") == True or "remote" in title.lower() or "remote" in desc.lower()),
                application_url=job_url,
                canonical_url=normalize_url(job_url),
                employment_type=str(row.get("job_type") or "Full-time") if str(row.get("job_type")).lower() != "nan" else "Full-time",
                salary_min=salary_min,
                salary_max=salary_max,
                currency=curr,
                skills_required=skills,
                posted_at=posted_at,
                raw_payload={"site": site, "scraped_live": True},
            )
            payloads.append(payload)

        logger.info(f"Extracted {len(payloads)} real live job payloads for '{term_clean}'.")
        return payloads
