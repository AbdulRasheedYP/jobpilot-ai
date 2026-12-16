import re
import uuid
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Tuple, Optional
from sqlalchemy.orm import Session
from backend.app.models.job import Job
from backend.app.models.job_match import JobMatch
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.services.preference_service import get_or_create_preferences
from backend.app.adapters.sources.base import is_valid_external_job_url


STOP_WORDS = {"and", "the", "for", "with", "level", "core", "general", "to", "in", "of", "at", "by", "on"}
SENIOR_TITLE_KEYWORDS = {"senior", "sr", "lead", "principal", "staff", "architect", "director", "head", "vp", "manager"}
JUNIOR_TITLE_KEYWORDS = {"intern", "trainee", "fresher", "entry", "junior", "jr", "associate", "graduate"}
GENERIC_SOFTWARE_TITLES = ("software engineer", "software developer", "sde", "web developer", "application developer")


def _normalize_compound_role_text(text: str) -> str:
    """Normalize compound tech role terms so Full-Stack/Fullstack and Back-End/Backend match consistently."""
    norm = (text or "").lower()
    for pat, repl in (
        (r"\bfull[\s\-_]*stack\b", "fullstack"),
        (r"\bback[\s\-_]*end\b", "backend"),
        (r"\bfront[\s\-_]*end\b", "frontend"),
        (r"\bdev[\s\-_]*ops\b", "devops"),
    ):
        norm = re.sub(pat, repl, norm)
    return norm

LOCATION_ALIASES = {
    "kochi": ("kochi", "cochin", "ernakulam", "infopark"),
    "ernakulam": ("ernakulam", "kochi", "cochin", "infopark"),
    "cochin": ("cochin", "kochi", "ernakulam"),
    "kerala": (
        "kerala", "keralam", "kochi", "cochin", "ernakulam", "infopark",
        "trivandrum", "thiruvananthapuram", "technopark", "calicut", "kozhikode", "cyberpark",
        "thrissur", "trichur", "kollam", "quilon", "palakkad", "palghat",
        "kannur", "cannanore", "kottayam", "alappuzha", "alleppey", "malappuram", "kasaragod",
    ),
    "trivandrum": ("trivandrum", "thiruvananthapuram", "technopark"),
    "thiruvananthapuram": ("thiruvananthapuram", "trivandrum", "technopark"),
    "calicut": ("calicut", "kozhikode", "cyberpark"),
    "kozhikode": ("kozhikode", "calicut", "cyberpark"),
    "tamil nadu": ("tamil nadu", "tamilnadu", "chennai", "madras", "coimbatore", "madurai", "trichy", "tiruchirappalli", "salem", "hosur"),
    "chennai": ("chennai", "madras", "tamil nadu", "tamilnadu"),
    "bangalore": ("bangalore", "bengaluru", "karnataka"),
    "bengaluru": ("bengaluru", "bangalore", "karnataka"),
    "karnataka": ("karnataka", "bengaluru", "bangalore", "mysuru", "mysore", "mangalore", "mangaluru"),
    "mumbai": ("mumbai", "navi mumbai", "thane", "bombay"),
    "pune": ("pune", "hinjewadi"),
    "delhi": ("delhi", "new delhi", "ncr", "noida", "gurgaon", "gurugram"),
    "gurugram": ("gurugram", "gurgaon", "delhi", "ncr"),
    "gurgaon": ("gurgaon", "gurugram", "delhi", "ncr"),
    "chennai": ("chennai", "madras"),
    "hyderabad": ("hyderabad", "cyberabad", "secunderabad", "telangana"),
    "india": ("india", "in", "kerala", "keralam", "kochi", "ernakulam", "trivandrum", "thiruvananthapuram", "calicut", "kozhikode", "tamil nadu", "karnataka", "bangalore", "bengaluru", "chennai", "hyderabad", "mumbai", "pune", "delhi", "noida", "gurugram"),
}

CONFLICTING_INDIAN_REGIONS = {
    "tamil nadu", "tamilnadu", "chennai", "madras", "coimbatore", "madurai", "trichy", "salem",
    "karnataka", "bengaluru", "bangalore", "mysuru", "mysore", "mangalore",
    "telangana", "hyderabad", "secunderabad", "andhra pradesh", "visakhapatnam", "vijayawada",
    "maharashtra", "mumbai", "navi mumbai", "pune", "nagpur",
    "delhi", "new delhi", "noida", "gurgaon", "gurugram", "haryana",
    "kolkata", "west bengal", "ahmedabad", "gujarat", "jaipur", "rajasthan", "chandigarh", "lucknow",
}

FOREIGN_COUNTRY_KEYWORDS = {
    "united states", "usa", "canada", "united kingdom", "uk", "germany",
    "france", "netherlands", "australia", "singapore", "dubai", "uae", "europe",
}


def _expand_allowed_location_tokens(candidate_locs: List[str]) -> set:
    allowed = set()
    for raw_loc in candidate_locs:
        loc = raw_loc.strip().lower()
        if not loc:
            continue
        allowed.add(loc)
        allowed.update(LOCATION_ALIASES.get(loc, (loc,)))
        for tok in re.split(r"[,/]+", loc):
            tok = tok.strip()
            if len(tok) >= 2:
                allowed.add(tok)
                allowed.update(LOCATION_ALIASES.get(tok, (tok,)))
    return allowed


def _has_conflicting_region(candidate_locs: List[str], job_loc_lower: str, job_title_lower: str, is_remote: bool) -> bool:
    """Reject jobs explicitly tied to a conflicting state/country when user picked a specific location."""
    if not candidate_locs or any(g in candidate_locs for g in ("remote", "worldwide", "all")):
        return False

    allowed_tokens = _expand_allowed_location_tokens(candidate_locs)
    combined_loc_text = f"{job_loc_lower} {job_title_lower}".strip()

    # Check if job explicitly belongs to a foreign country not selected by user
    if any(_word_in_text(fc, job_loc_lower) and fc not in allowed_tokens for fc in FOREIGN_COUNTRY_KEYWORDS):
        if "india" in allowed_tokens or not any(tok in allowed_tokens for tok in ("us", "usa", "uk", "canada", "europe", "australia", "uae")):
            return True

    # If user picked specific Indian state(s)/city(ies) (without broad 'india'), block other Indian states/cities
    if "india" not in allowed_tokens:
        has_allowed_in_text = any(_word_in_text(tok, combined_loc_text) for tok in allowed_tokens if len(tok) >= 3)
        conflicting = CONFLICTING_INDIAN_REGIONS - allowed_tokens
        if not has_allowed_in_text and any(_word_in_text(c, combined_loc_text) for c in conflicting):
            return True
        if is_remote and job_loc_lower and job_loc_lower not in ("remote", "anywhere"):
            # On remote jobs, reject if remote location names a conflicting Indian state/city
            if any(_word_in_text(c, job_loc_lower) for c in conflicting):
                return True

    return False


def _location_matches(candidate_locs: List[str], job_loc_lower: str) -> bool:
    """Match candidate location preferences against normalized API job locations (including regional spellings)."""
    if not candidate_locs:
        return True
    if any(g in candidate_locs for g in ("remote", "worldwide", "all")):
        return True
    if not job_loc_lower:
        return False

    for raw_loc in candidate_locs:
        loc = raw_loc.strip().lower()
        if not loc:
            continue
        if loc in job_loc_lower:
            return True
        # Split composite inputs like "Kochi, Kerala" so primary city/state matches "Kochi, Keralam, India"
        tokens = [t.strip() for t in re.split(r"[,/]+", loc) if len(t.strip()) >= 2]
        for tok in tokens:
            if tok in ("in", "us", "uk") and tok not in job_loc_lower.split():
                continue
            aliases = LOCATION_ALIASES.get(tok, (tok,))
            if any(_word_in_text(alias, job_loc_lower) for alias in aliases):
                return True
    return False


def _word_in_text(word: str, text: str) -> bool:
    if re.search(r"\b" + re.escape(word) + r"\b", text):
        return True
    # Match compound tech terms written with or without spaces (e.g. "UiPath" <-> "Ui Path")
    if len(word) >= 5 and " " not in word:
        compact_text = re.sub(r"\s+", "", text)
        if word in compact_text:
            return True
    return False


def _estimate_candidate_experience_years(user: UserProfile) -> float:
    """Estimate total candidate experience in years from confirmed experience entries."""
    experiences = user.experience or []
    if not experiences:
        return 0.0

    current_year = datetime.now(timezone.utc).year
    total_years = 0.0
    for exp in experiences:
        if not isinstance(exp, dict):
            total_years += 1.0
            continue
        start_str = str(exp.get("start_date") or "")
        end_str = str(exp.get("end_date") or "")
        start_years = re.findall(r"\b(19\d{2}|20\d{2})\b", start_str)
        end_years = re.findall(r"\b(19\d{2}|20\d{2})\b", end_str)
        if start_years:
            sy = int(start_years[0])
            if "present" in end_str.lower() or "current" in end_str.lower() or not end_years:
                ey = current_year
            else:
                ey = int(end_years[0])
            total_years += max(0.5, float(ey - sy))
        else:
            total_years += 1.0
    return round(total_years, 1)


def _check_experience_compatibility(
    user: UserProfile,
    pref: JobPreference,
    job: Job,
) -> Tuple[str, Optional[str]]:
    """Step 2 Gate: Strictly enforce candidate experience tier (prevent experienced jobs on Fresher filter)."""
    title_lower = (job.title or "").lower()
    exp_level = (job.experience_level or "").lower()
    desc_lower = (job.description or "").lower()

    pref_levels = {lvl.lower().strip() for lvl in (pref.experience_levels or []) if lvl and lvl.strip()}
    if not pref_levels and not (user.experience or []):
        # Only gate seniority when candidate has configured experience levels or experience entries
        return "PASS", None

    candidate_years = _estimate_candidate_experience_years(user)
    seeks_senior = any(lvl in pref_levels for lvl in ("senior", "lead", "mid", "manager", "director"))
    fresher_only = "fresher" in pref_levels and not (pref_levels & {"junior", "mid", "senior", "lead", "manager", "director"})
    entry_only = bool(pref_levels) and pref_levels.issubset({"fresher", "junior", "intern", "trainee", "entry"})

    job_is_senior = any(_word_in_text(k, title_lower) or _word_in_text(k, exp_level) for k in SENIOR_TITLE_KEYWORDS)
    job_is_mid_or_exp = (
        exp_level in ("mid", "senior", "lead")
        or "experienced" in exp_level
        or any(_word_in_text(k, title_lower) for k in ("mid-level", "mid level", "experienced"))
    )

    # Extract ranges like "1-3 years", "2 - 5 yrs", "0 to 1 years"
    range_matches = re.findall(r"\b(\d{1,2})\s*(?:-|to|–)\s*(\d{1,2})\s*\+?\s*(?:years|yrs)\b", f"{title_lower} {desc_lower}")
    min_range_yrs = [int(a) for a, b in range_matches if int(b) <= 25]
    max_range_yrs = [int(b) for a, b in range_matches if int(b) <= 25]

    # Extract explicit minimums like "2+ years", "minimum 3 years", "requires 2 yrs experience"
    single_matches = re.findall(r"(?:min(?:imum)?\s+|requires?\s+|at\s+least\s+)?(\d{1,2})\s*\+\s*(?:years|yrs)", f"{title_lower} {desc_lower}")
    worded_matches = re.findall(r"(?:minimum|at\s+least|experience\s*[:\-]?)\s*(\d{1,2})\s*(?:years|yrs)", f"{title_lower} {desc_lower}")
    explicit_mins = [int(y) for y in (single_matches + worded_matches) if int(y) <= 25]

    all_years = re.findall(r"\b(\d{1,2})\s*\+?\s*(?:years|yrs)\b", f"{title_lower} {desc_lower}")
    max_req_years = max([int(y) for y in all_years if int(y) <= 25] + max_range_yrs, default=0)
    min_req_years = max(min_range_yrs + explicit_mins, default=0)

    is_entry_tagged = any(_word_in_text(k, title_lower) or _word_in_text(k, exp_level) for k in JUNIOR_TITLE_KEYWORDS)

    if fresher_only:
        if job_is_senior or job_is_mid_or_exp:
            return (
                "FAIL",
                f"Role '{job.title}' targets experienced/senior candidates, outside Fresher filter.",
            )
        if min_req_years >= 2 or max_req_years >= 3 or (min_req_years >= 1 and not is_entry_tagged and "0" not in range_matches):
            return (
                "FAIL",
                f"Role '{job.title}' requires {min_req_years or max_req_years}+ years experience, outside Fresher filter.",
            )
    elif entry_only:
        if job_is_senior or exp_level == "senior" or min_req_years >= 3 or max_req_years >= 4:
            return (
                "FAIL",
                f"Role '{job.title}' requires senior/mid-level experience ({max_req_years or '3+'} yrs), outside entry-level filter.",
            )
    elif (job_is_senior or max_req_years >= 5) and candidate_years < 2.5 and not seeks_senior:
        return (
            "FAIL",
            f"Role '{job.title}' requires senior/experienced background, outside candidate's confirmed experience ({candidate_years} yrs).",
        )
    return "PASS", None


def _check_salary_compatibility(
    pref: JobPreference,
    job: Job,
) -> Tuple[str, Optional[str]]:
    """Step 1 Gate: Verify disclosed salary meets minimum expectation without fabricating missing data."""
    if pref.min_salary is None or pref.min_salary <= 0:
        return "PASS", None

    job_sal_upper = job.salary_max or job.salary_min
    if not job_sal_upper or job_sal_upper <= 0:
        return "NOT_DISCLOSED", None

    pref_curr = (pref.currency or "INR").upper()
    job_curr = (job.currency or pref_curr).upper()
    if pref_curr != job_curr:
        return "NOT_DISCLOSED", None

    pref_min = float(pref.min_salary)
    # Normalize Indian LPA input (e.g., 6 LPA -> 600000 INR) when job salary is stored annually
    if pref_curr == "INR" and pref_min < 500 and job_sal_upper >= 10000:
        pref_min *= 100000.0

    if job_sal_upper < pref_min:
        return (
            "FAIL",
            f"Disclosed salary ({job_sal_upper} {job_curr}) is below candidate minimum ({int(pref_min)} {pref_curr}).",
        )
    return "PASS", None


def check_eligibility(
    user: UserProfile,
    pref: JobPreference,
    job: Job,
) -> Tuple[bool, Dict[str, Any], List[str]]:
    """
    Deterministic Multi-Layer Hard Gate Checks:
    Layer 1 (Search Criteria): Company exclusion, Target Role match, Location/Work Mode, Date Freshness, Salary.
    Layer 2 (Profile Eligibility): Experience compatibility, Work authorization.
    Layer 4 (URL Safety): Valid external HTTP(S) application URL.
    """
    details: Dict[str, Any] = {}
    reasons: List[str] = []

    # 1. Company exclusion check
    excluded = [c.lower().strip() for c in (pref.excluded_companies or [])]
    if job.company_name.lower().strip() in excluded:
        details["company_exclusion"] = "FAIL"
        reasons.append(f"Company '{job.company_name}' is in excluded companies list.")
        return False, details, reasons
    details["company_exclusion"] = "PASS"

    # 2. Target Role suitability check (compound-normalized + CV-verified software title alignment)
    target_roles = [r.lower().strip() for r in (pref.target_roles or []) if r and r.strip()]
    job_title_lower = (job.title or "").lower()
    norm_job_title = _normalize_compound_role_text(job_title_lower)

    if not target_roles:
        details["role_suitability"] = "PASS"
    else:
        title_matches = False
        for target_role in target_roles:
            norm_target = _normalize_compound_role_text(target_role)
            if norm_target == norm_job_title or norm_target in norm_job_title:
                title_matches = True
                break
            role_words = [w for w in re.split(r"[\s,/()-]+", norm_target) if len(w) >= 2 and w not in STOP_WORDS]
            non_generic = [w for w in role_words if w not in {"developer", "engineer", "executive", "analyst", "manager", "associate", "specialist", "intern", "trainee"}]
            words_to_match = non_generic if non_generic else role_words
            if words_to_match and any(_word_in_text(w, norm_job_title) for w in words_to_match):
                title_matches = True
                break

        # Allow general Software Engineer / SDE / Web Developer postings when job explicitly overlaps candidate CV skills
        if not title_matches and any(gt in norm_job_title for gt in GENERIC_SOFTWARE_TITLES):
            seeks_software_role = any(
                k in " ".join(target_roles)
                for k in ("developer", "engineer", "backend", "fullstack", "full-stack", "frontend", "ai", "sde", "software")
            )
            if seeks_software_role:
                cv_skills_lower = [
                    (s.strip().lower() if isinstance(s, str) else str(s.get("name", "")).strip().lower())
                    for s in (user.skills or [])
                    if s
                ]
                job_skill_blob = " ".join(
                    [norm_job_title, (job.description or "").lower()]
                    + [str(s).lower() for s in (job.skills_required or []) if s]
                )
                if any(_word_in_text(sk, job_skill_blob) for sk in cv_skills_lower if sk):
                    title_matches = True

        if not title_matches:
            details["role_suitability"] = "FAIL"
            reasons.append(f"Role '{job.title}' does not match target roles ({', '.join(pref.target_roles or target_roles)}).")
            return False, details, reasons
        details["role_suitability"] = "PASS"

    # 3. Work mode & Strict Location check
    allowed_modes = [m.lower() for m in (pref.work_modes or ["remote", "onsite"])]
    pref_locs = [l.strip().lower() for l in (pref.target_countries or []) if l and l.strip()]
    candidate_locs = pref_locs if pref_locs else [
        l.strip().lower() for l in (user.preferred_locations or []) if l and l.strip()
    ]
    job_loc_lower = (job.location or "").lower()

    if _has_conflicting_region(candidate_locs, job_loc_lower, job_title_lower, bool(job.is_remote)):
        details["work_mode"] = "FAIL"
        reasons.append(f"Location '{job.location or job.title}' conflicts with target search locations ({', '.join(pref.target_countries or candidate_locs)}).")
        return False, details, reasons

    job_mode_blob = f"{job_title_lower} {(job.employment_type or '').lower()} {job_loc_lower}"
    job_is_hybrid = "hybrid" in job_mode_blob

    if job.is_remote:
        if "remote" in allowed_modes or ("hybrid" in allowed_modes and job_is_hybrid):
            details["work_mode"] = "PASS"
        else:
            details["work_mode"] = "FAIL"
            reasons.append("Job is remote but remote work is not enabled in preferences.")
            return False, details, reasons
    else:
        if "onsite" not in allowed_modes and not ("hybrid" in allowed_modes and job_is_hybrid):
            details["work_mode"] = "FAIL"
            reasons.append("Job is onsite/non-remote but only Remote work mode is selected in preferences.")
            return False, details, reasons
        if _location_matches(candidate_locs, job_loc_lower):
            details["work_mode"] = "PASS"
        else:
            details["work_mode"] = "FAIL"
            reasons.append(f"Location '{job.location}' does not match candidate target search locations ({', '.join(pref.target_countries or [])}).")
            return False, details, reasons

    # 4. Date freshness check (covers both posted_at timestamp and stale relative-age text in aggregator titles)
    freshness_days = getattr(pref, "posted_within_days", None)
    if freshness_days and freshness_days > 0:
        age_match = re.search(r"\b(\d+)\s+(day|days|week|weeks|month|months|year|years)\s+ago\b", job_title_lower)
        if age_match:
            qty = int(age_match.group(1))
            unit = age_match.group(2)
            mult = 365 if "year" in unit else 30 if "month" in unit else 7 if "week" in unit else 1
            title_age_days = qty * mult
            if title_age_days > freshness_days:
                details["date_freshness"] = "FAIL"
                reasons.append(
                    f"Listing title states '{age_match.group(0)}' ({title_age_days}d ago), older than the {freshness_days}-day search threshold."
                )
                return False, details, reasons

        job_date = job.posted_at or job.created_at
        if job_date:
            now = datetime.now(timezone.utc)
            if job_date.tzinfo is None:
                job_date = job_date.replace(tzinfo=timezone.utc)
            cutoff = now - timedelta(days=freshness_days)
            if job_date < cutoff:
                details["date_freshness"] = "FAIL"
                reasons.append(f"Job posted on {job_date.strftime('%Y-%m-%d')} is older than the {freshness_days}-day search threshold.")
                return False, details, reasons
    details["date_freshness"] = "PASS"

    # 5. Salary compatibility check (Search Criteria)
    sal_status, sal_reason = _check_salary_compatibility(pref, job)
    details["salary_compatibility"] = sal_status
    if sal_status == "FAIL" and sal_reason:
        reasons.append(sal_reason)
        return False, details, reasons

    # 6. Experience compatibility check (Profile Eligibility)
    exp_status, exp_reason = _check_experience_compatibility(user, pref, job)
    details["experience_compatibility"] = exp_status
    if exp_status == "FAIL" and exp_reason:
        reasons.append(exp_reason)
        return False, details, reasons

    # 7. Work authorization check (Profile Eligibility)
    desc_lower = (job.description or "").lower()
    if ("no sponsorship" in desc_lower or "citizens only" in desc_lower) and user.sponsorship_required:
        details["work_authorization"] = "FAIL"
        reasons.append("Job requires independent citizenship/authorization; sponsorship not provided.")
        return False, details, reasons
    details["work_authorization"] = "PASS"

    # 8. URL verification check (skip domain blocklist only if explicitly mock_portal in test suite)
    app_url = (job.application_url or "").strip()
    source_code = job.source.code if getattr(job, "source", None) else None
    if source_code and source_code != "mock_portal":
        url_ok = is_valid_external_job_url(app_url)
    else:
        url_ok = app_url.startswith("http://") or app_url.startswith("https://")

    if not url_ok:
        details["url_verification"] = "FAIL"
        reasons.append("Job does not provide a valid verified application URL.")
        return False, details, reasons
    details["url_verification"] = "PASS"

    overall_passed = all(status != "FAIL" for status in details.values())
    return overall_passed, details, reasons


def calculate_match_score(
    user: UserProfile,
    pref: JobPreference,
    job: Job,
) -> Dict[str, Any]:
    """
    Weighted Match Scoring Engine (100 Points Total):
    - CV & Profile Skills match: 40%
    - Role & responsibility alignment: 25%
    - Experience fit: 15%
    - Location and work mode: 10%
    - Education & domain fit: 10%
    """
    reasons: List[str] = []
    user_skills = [
        (s.strip().lower() if isinstance(s, str) else str(s.get("name", "")).strip().lower())
        for s in (user.skills or [])
        if s
    ]
    user_skills = [s for s in user_skills if s]
    job_skills = [s.strip().lower() for s in (job.skills_required or []) if isinstance(s, str) and s.strip()]
    job_desc = (job.description or "").lower()

    # --- 1. Skills Match (Weight: 40%) ---
    matched_skills: List[str] = []
    missing_skills: List[str] = []

    def _is_skill_match(us: str, js: str) -> bool:
        if us == js:
            return True
        if len(js) >= 3 and _word_in_text(js, us):
            return True
        if len(us) >= 3 and _word_in_text(us, js):
            return True
        return False

    if job_skills:
        for js in job_skills:
            if any(_is_skill_match(us, js) for us in user_skills):
                matched_skills.append(js)
            else:
                missing_skills.append(js)
        denominator = max(len(job_skills), 3) if len(job_skills) < 3 else len(job_skills)
        skill_ratio = len(matched_skills) / denominator
    else:
        for us in user_skills:
            if _word_in_text(us, job_desc):
                matched_skills.append(us)
            else:
                missing_skills.append(us)
        # Normalize against realistic expected overlap (min 4 skills) so broad CVs score accurately
        denom = max(min(len(user_skills), 6), 1)
        skill_ratio = min(1.0, len(matched_skills) / denom) if user_skills else 0.0

    skills_score = round(min(1.0, skill_ratio) * 40.0, 1)
    if matched_skills:
        reasons.append(f"Matched CV skills: {', '.join(matched_skills[:5])} ({skills_score}/40 pts)")
    if missing_skills:
        reasons.append(f"Skills to highlight: {', '.join(missing_skills[:3])}")

    # --- 2. Role & Responsibility Match (Weight: 25%) ---
    title_lower = (job.title or "").lower()
    norm_title = _normalize_compound_role_text(title_lower)
    target_roles = [r.lower().strip() for r in (pref.target_roles or ["Python Developer"]) if r and r.strip()]

    role_ratio = 0.0
    for tr in target_roles:
        norm_tr = _normalize_compound_role_text(tr)
        if norm_tr == norm_title:
            role_ratio = 1.0
            break
        role_words = [w for w in re.split(r"[\s,/()-]+", norm_tr) if len(w) >= 2 and w not in STOP_WORDS]
        if role_words and all(_word_in_text(w, norm_title) for w in role_words):
            role_ratio = max(role_ratio, 0.92)
        elif any(_word_in_text(w, norm_title) for w in role_words if len(w) > 3 and w not in {"full", "lead"}):
            role_ratio = max(role_ratio, 0.78)

    if role_ratio == 0.0 and any(gt in norm_title for gt in GENERIC_SOFTWARE_TITLES) and matched_skills:
        role_ratio = 0.76

    role_score = round(role_ratio * 25.0, 1)
    reasons.append(f"Role title alignment: {job.title} ({role_score}/25 pts)")

    # --- 3. Experience Fit (Weight: 15%) ---
    exp_level = (job.experience_level or "").lower()
    candidate_years = _estimate_candidate_experience_years(user)

    if any(_word_in_text(lvl, title_lower) or _word_in_text(lvl, exp_level) for lvl in JUNIOR_TITLE_KEYWORDS):
        exp_score = 15.0 if candidate_years <= 2.5 else 11.0
        reasons.append(f"Experience fits junior/entry level ({exp_score}/15 pts)")
    elif any(_word_in_text(lvl, title_lower) or _word_in_text(lvl, exp_level) for lvl in SENIOR_TITLE_KEYWORDS):
        exp_score = 14.0 if candidate_years >= 3.0 else 4.0
        reasons.append(f"Seniority fit evaluation ({exp_score}/15 pts)")
    else:
        exp_score = 13.0 if candidate_years >= 1.0 else 11.0
        reasons.append(f"General experience alignment ({exp_score}/15 pts)")

    # --- 4. Location and Work Mode (Weight: 10%) ---
    if job.is_remote:
        location_score = 10.0
        reasons.append("Remote work mode matches preference (10/10 pts)")
    else:
        candidate_locs = [l.lower() for l in (user.preferred_locations or []) + (pref.target_countries or []) if l]
        if _location_matches(candidate_locs, (job.location or "").lower()):
            location_score = 10.0
            reasons.append(f"Location '{job.location}' matches target locations (10/10 pts)")
        else:
            location_score = 4.0
            reasons.append(f"Location '{job.location}' requires relocation (4/10 pts)")

    # --- 5. Education & Domain Fit (Weight: 10%) ---
    user_education = user.education or []
    if user_education:
        education_score = 10.0
        reasons.append("Confirmed education credentials verified (10/10 pts)")
    else:
        education_score = 6.0
        reasons.append("Baseline profile qualification check (6/10 pts)")

    overall = round(skills_score + role_score + exp_score + location_score + education_score, 1)
    overall = min(100.0, max(0.0, overall))

    return {
        "overall_score": overall,
        "score_breakdown": {
            "skills_match": skills_score,
            "role_match": role_score,
            "experience_fit": exp_score,
            "location_fit": location_score,
            "education_fit": education_score,
        },
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "decision_reasons": reasons,
    }


def _build_validation_steps(
    eligibility_passed: bool,
    eligibility_details: Dict[str, Any],
    overall_score: float,
    min_threshold: int,
    matched_skills: List[str],
    job: Job,
) -> List[Dict[str, Any]]:
    """Build step-by-step audit checklist for transparent UI rendering."""
    search_checks = {
        "role": eligibility_details.get("role_suitability", "PENDING"),
        "location_mode": eligibility_details.get("work_mode", "PENDING"),
        "freshness": eligibility_details.get("date_freshness", "PASS"),
        "salary": eligibility_details.get("salary_compatibility", "NOT_DISCLOSED"),
        "company": eligibility_details.get("company_exclusion", "PASS"),
    }
    search_passed = all(v != "FAIL" for v in search_checks.values()) and eligibility_details.get("role_suitability") == "PASS"

    profile_checks = {
        "experience": eligibility_details.get("experience_compatibility", "PASS" if eligibility_passed else "PENDING"),
        "work_auth": eligibility_details.get("work_authorization", "PASS" if eligibility_passed else "PENDING"),
    }
    profile_passed = eligibility_passed and all(v != "FAIL" for v in profile_checks.values())

    cv_passed = eligibility_passed and overall_score >= float(min_threshold)
    url_passed = eligibility_details.get("url_verification", "PASS" if job.application_url else "FAIL") == "PASS"

    return [
        {
            "step": 1,
            "key": "search_criteria",
            "label": "Search Fields Match",
            "status": "PASS" if search_passed else "FAIL",
            "checks": search_checks,
        },
        {
            "step": 2,
            "key": "profile_fit",
            "label": "Profile Eligibility",
            "status": "PASS" if profile_passed else "FAIL",
            "checks": profile_checks,
        },
        {
            "step": 3,
            "key": "cv_match",
            "label": f"CV Match ({round(overall_score)}% >= {min_threshold}%)",
            "status": "PASS" if cv_passed else "FAIL",
            "score": overall_score,
            "threshold": min_threshold,
            "matched_skills_count": len(matched_skills),
        },
        {
            "step": 4,
            "key": "link_verified",
            "label": "Verified Apply Link",
            "status": "PASS" if url_passed else "FAIL",
            "url": job.application_url,
        },
    ]


def validate_fetched_payload_for_candidate(
    user: UserProfile,
    pref: JobPreference,
    source_code: str,
    source_id: uuid.UUID,
    payload: Any,
) -> Tuple[bool, float, Optional[str]]:
    """
    Pre-DB In-Memory Validator Gate:
    Validates a raw API JobPayload against the candidate's search criteria,
    profile eligibility, and CV match threshold BEFORE writing to the database.
    Returns (is_qualified, score, reject_reason).
    """
    if source_code != "mock_portal" and not is_valid_external_job_url(payload.application_url):
        return False, 0.0, "Invalid or placeholder external URL"

    # Build a detached transient Job instance (no relationship backrefs) for deterministic evaluation
    transient_job = Job(
        id=uuid.uuid4(),
        source_id=source_id,
        external_id=payload.external_id,
        company_name=payload.company_name or "Unknown Company",
        title=payload.title or "",
        description=payload.description or "",
        location=payload.location or "",
        is_remote=bool(payload.is_remote),
        employment_type=payload.employment_type,
        experience_level=payload.experience_level,
        salary_min=payload.salary_min,
        salary_max=payload.salary_max,
        currency=payload.currency,
        skills_required=list(payload.skills_required or []),
        application_url=payload.application_url,
        canonical_url=payload.canonical_url or payload.application_url,
        posted_at=payload.posted_at,
        is_active=True,
    )

    passed, details, reasons = check_eligibility(user=user, pref=pref, job=transient_job)
    if not passed:
        return False, 0.0, (reasons[0] if reasons else "Failed eligibility gate")

    score_data = calculate_match_score(user=user, pref=pref, job=transient_job)
    overall_score = float(score_data["overall_score"])
    min_threshold = float(pref.min_match_score if pref.min_match_score is not None else 65)
    if overall_score < min_threshold:
        return False, overall_score, f"Score {overall_score}% below threshold {min_threshold}%"

    return True, overall_score, None


def evaluate_and_save_match(
    db: Session,
    user: UserProfile,
    job: Job,
) -> JobMatch:
    """Evaluates 3-layer eligibility & CV match score and persists JobMatch with validation_steps."""
    pref = get_or_create_preferences(db, user.id)

    passed, eligibility_details, elig_reasons = check_eligibility(user=user, pref=pref, job=job)
    score_data = calculate_match_score(user=user, pref=pref, job=job)

    overall_score = score_data["overall_score"]
    if not passed:
        if eligibility_details.get("role_suitability") == "FAIL":
            overall_score = min(overall_score, 25.0)
        elif eligibility_details.get("company_exclusion") == "FAIL":
            overall_score = 0.0
        else:
            overall_score = min(overall_score, 45.0)

    min_threshold = pref.min_match_score if pref.min_match_score is not None else 65
    eligibility_details["validation_steps"] = _build_validation_steps(
        eligibility_passed=passed,
        eligibility_details=eligibility_details,
        overall_score=overall_score,
        min_threshold=min_threshold,
        matched_skills=score_data["matched_skills"],
        job=job,
    )

    combined_reasons = elig_reasons + score_data["decision_reasons"]

    match = (
        db.query(JobMatch)
        .filter(JobMatch.job_id == job.id, JobMatch.user_profile_id == user.id)
        .first()
    )
    if not match:
        match = JobMatch(
            id=uuid.uuid4(),
            job_id=job.id,
            user_profile_id=user.id,
            eligibility_passed=passed,
            eligibility_details=eligibility_details,
            overall_score=overall_score,
            score_breakdown=score_data["score_breakdown"],
            matched_skills=score_data["matched_skills"],
            missing_skills=score_data["missing_skills"],
            decision_reasons=combined_reasons,
        )
        db.add(match)
    else:
        match.eligibility_passed = passed
        match.eligibility_details = eligibility_details
        match.overall_score = overall_score
        match.score_breakdown = score_data["score_breakdown"]
        match.matched_skills = score_data["matched_skills"]
        match.missing_skills = score_data["missing_skills"]
        match.decision_reasons = combined_reasons

    db.commit()
    db.refresh(match)
    return match


def batch_evaluate_jobs(
    db: Session,
    user: UserProfile,
    limit: int = 50,
    force_reevaluate: bool = False,
    priority_job_ids: Optional[List[uuid.UUID]] = None,
    strict_priority_only: bool = False,
) -> Tuple[int, int, int]:
    """
    Evaluate active jobs for the candidate profile.
    When strict_priority_only=True, evaluates ONLY jobs fetched/validated for this
    candidate run instead of mixing unrelated jobs from other users in the database.
    """
    from sqlalchemy import select

    target_jobs: List[Job] = []
    seen_ids = set()

    if priority_job_ids:
        unique_priority_ids = list(dict.fromkeys(priority_job_ids))
        priority_jobs = (
            db.query(Job)
            .filter(Job.is_active == True, Job.id.in_(unique_priority_ids))
            .all()
        )
        for job in priority_jobs:
            if job.id not in seen_ids:
                target_jobs.append(job)
                seen_ids.add(job.id)

    remaining = 0 if strict_priority_only else max(0, limit - len(target_jobs))
    if remaining > 0:
        if force_reevaluate:
            extra_jobs = (
                db.query(Job)
                .filter(Job.is_active == True)
                .order_by(Job.created_at.desc())
                .limit(remaining + len(seen_ids))
                .all()
            )
        else:
            evaluated_ids_stmt = (
                select(JobMatch.job_id)
                .filter(JobMatch.user_profile_id == user.id)
            )
            extra_jobs = (
                db.query(Job)
                .filter(Job.is_active == True, ~Job.id.in_(evaluated_ids_stmt))
                .order_by(Job.created_at.desc())
                .limit(remaining + len(seen_ids))
                .all()
            )
        for job in extra_jobs:
            if job.id not in seen_ids and len(target_jobs) < max(limit, len(priority_job_ids or [])):
                target_jobs.append(job)
                seen_ids.add(job.id)

    evaluated_count = 0
    eligible_count = 0
    strong_matches = 0

    for job in target_jobs:
        match = evaluate_and_save_match(db=db, user=user, job=job)
        evaluated_count += 1
        if match.eligibility_passed:
            eligible_count += 1
        if match.eligibility_passed and match.overall_score >= 80.0:
            strong_matches += 1

    return evaluated_count, eligible_count, strong_matches
