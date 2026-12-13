import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional, List, Dict, Any
from urllib.parse import urlparse, urlunparse, parse_qs, urlencode


BLOCKED_DOMAINS = {
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
    "example.com",
    "example.org",
    "example.net",
    "testserver",
}


def strip_html(html_str: str) -> str:
    """Removes HTML tags and normalizes whitespace."""
    if not html_str:
        return ""
    text = re.sub(r"<[^>]+>", " ", html_str)
    return " ".join(text.split())


def is_valid_external_job_url(url: str) -> bool:
    """Validate that a job application URL is a real, external HTTP(S) link."""
    if not url or not isinstance(url, str):
        return False
    try:
        parsed = urlparse(url.strip())
    except Exception:
        return False

    if parsed.scheme.lower() not in ("http", "https"):
        return False
    host = (parsed.hostname or "").lower()
    if not host or "." not in host:
        return False
    if host in BLOCKED_DOMAINS or any(host.endswith(f".{d}") for d in BLOCKED_DOMAINS):
        return False
    if "/mock/apply" in parsed.path.lower():
        return False
    return True


COUNTRY_ISO_MAP = {
    "india": "in",
    "kochi": "in",
    "kerala": "in",
    "trivandrum": "in",
    "calicut": "in",
    "thrissur": "in",
    "bangalore": "in",
    "bengaluru": "in",
    "hyderabad": "in",
    "chennai": "in",
    "mumbai": "in",
    "pune": "in",
    "delhi": "in",
    "noida": "in",
    "gurgaon": "in",
    "gurugram": "in",
    "coimbatore": "in",
    "uae": "ae",
    "dubai": "ae",
    "abu dhabi": "ae",
    "united arab emirates": "ae",
    "uk": "gb",
    "united kingdom": "gb",
    "london": "gb",
    "manchester": "gb",
    "usa": "us",
    "united states": "us",
    "new york": "us",
    "california": "us",
    "canada": "ca",
    "toronto": "ca",
    "australia": "au",
    "sydney": "au",
    "singapore": "sg",
    "germany": "de",
    "berlin": "de",
}


def resolve_country_code(location: Optional[str], default: str = "in") -> str:
    """Resolve two-letter ISO country code from a location keyword."""
    if not location:
        return default
    loc_lower = location.lower()
    for key, code in COUNTRY_ISO_MAP.items():
        if key in loc_lower:
            return code
    return default


def matches_search_query(content_to_match: str, search_term: str) -> bool:
    """Check whether a job text matches a search role/query with sensible keyword precision."""
    if not search_term or not search_term.strip():
        return True
    term_raw = search_term.strip().lower()
    term_clean = re.sub(r"\(.*?\)|\[.*?\]", " ", term_raw).strip()
    if term_raw in content_to_match or (term_clean and term_clean in content_to_match):
        return True

    generic_titles = {"developer", "engineer", "specialist", "executive", "analyst", "manager", "associate", "intern", "trainee", "junior", "senior"}
    keywords = [k for k in re.split(r"[\s,/]+", term_clean) if len(k) >= 2]
    key_terms = [k for k in keywords if k not in generic_titles]
    terms_to_check = key_terms if key_terms else keywords
    return any(re.search(r"\b" + re.escape(k) + r"\b", content_to_match) for k in terms_to_check)


def parse_posted_at(value: Any) -> Optional[datetime]:
    """Parse Unix epoch timestamps or ISO-8601 date strings into UTC-aware datetimes."""
    if value is None or value == "":
        return None
    try:
        if isinstance(value, (int, float)):
            return datetime.fromtimestamp(int(value), tz=timezone.utc)
        raw_str = str(value).strip()
        if not raw_str or raw_str.lower() == "nan":
            return None
        if raw_str.isdigit():
            return datetime.fromtimestamp(int(raw_str), tz=timezone.utc)
        dt = datetime.fromisoformat(raw_str.replace("Z", "+00:00"))
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def location_matches_remote_pool(
    target_location: Optional[str],
    job_location: str,
    is_remote: bool = False,
) -> bool:
    """Match a remote/regional job location against a candidate location query."""
    if not target_location or target_location.lower() in ("remote", "worldwide", "anywhere", "all"):
        return True
    loc_lower = target_location.lower()
    req_lower = (job_location or "").lower()
    if any(g in req_lower for g in ("worldwide", "anywhere", "global", "remote")):
        return True
    return loc_lower in req_lower or is_remote


@dataclass
class JobPayload:
    external_id: str
    title: str
    company_name: str
    description: str
    location: str
    is_remote: bool
    application_url: str
    canonical_url: str
    employment_type: Optional[str] = None
    experience_level: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: Optional[str] = "USD"
    skills_required: List[str] = field(default_factory=list)
    posted_at: Optional[datetime] = None
    raw_payload: Dict[str, Any] = field(default_factory=dict)


def normalize_url(url: str) -> str:
    """
    Cleans tracking parameters (utm_*, ref, gh_src, etc.) and normalizes
    the URL to provide deterministic deduplication.
    """
    if not url:
        return ""
    parsed = urlparse(url)
    clean_scheme = parsed.scheme.lower()
    clean_netloc = parsed.netloc.lower()
    clean_path = parsed.path.rstrip("/")

    # Strip standard marketing tracking parameters
    tracking_params = {
        "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
        "ref", "gh_src", "source", "fbclid", "gclid", "tracking_id", "trk"
    }
    query_params = parse_qs(parsed.query, keep_blank_values=False)
    filtered_params = {
        k: v for k, v in query_params.items() if k.lower() not in tracking_params
    }
    clean_query = urlencode(filtered_params, doseq=True)

    return urlunparse((clean_scheme, clean_netloc, clean_path, "", clean_query, ""))


class JobSourceAdapter(ABC):
    """Abstract Base Class for all permitted job board and portal adapters."""

    @property
    @abstractmethod
    def source_code(self) -> str:
        """Unique identifier code for the source (e.g. 'arbeitnow', 'adzuna')."""
        pass

    @abstractmethod
    async def fetch_jobs(
        self,
        search_term: str,
        location: Optional[str] = None,
        page: int = 1,
        posted_within_days: Optional[int] = None,
        remote_only: bool = False,
        experience_levels: Optional[List[str]] = None,
    ) -> List[JobPayload]:
        """Fetch and normalize jobs from the external source."""
        pass
