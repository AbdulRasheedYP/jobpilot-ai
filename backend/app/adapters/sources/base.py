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
    ) -> List[JobPayload]:
        """Fetch and normalize jobs from the external source."""
        pass
