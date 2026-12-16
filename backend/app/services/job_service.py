import re
import uuid
import math
import hashlib
import logging
from typing import Optional, List, Dict, Any, Tuple, Callable, Set
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, desc, func, and_
from fastapi import HTTPException, status
from backend.app.models.job import Job, JobSource, Company
from backend.app.models.job_match import JobMatch
from backend.app.models.saved_job import SavedJob
from backend.app.models.application import Application
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.job import JobSourceCreate, JobSourceUpdate, JobSyncResponse
from backend.app.adapters.sources import get_source_adapter
from backend.app.adapters.sources.base import normalize_url, is_valid_external_job_url

logger = logging.getLogger(__name__)

DEFAULT_SOURCES = [
    {
        "name": "JSearch Live Jobs (Google/LinkedIn/Indeed)",
        "code": "jsearch",
        "adapter_class": "JSearchAdapter",
        "is_enabled": True,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 30,
        "config": {},
    },
    {
        "name": "SerpApi Google Jobs Feed",
        "code": "serpapi",
        "adapter_class": "SerpApiGoogleJobsAdapter",
        "is_enabled": False,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 30,
        "config": {},
    },
    {
        "name": "Remotive Official Feed",
        "code": "remotive",
        "adapter_class": "RemotiveAdapter",
        "is_enabled": True,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 30,
        "config": {},
    },
    {
        "name": "RemoteOK Official Feed",
        "code": "remoteok",
        "adapter_class": "RemoteOKAdapter",
        "is_enabled": False,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 20,
        "config": {},
    },
    {
        "name": "Arbeitnow Official Feed",
        "code": "arbeitnow",
        "adapter_class": "ArbeitnowAdapter",
        "is_enabled": False,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 30,
        "config": {},
    },
    {
        "name": "Adzuna Official Jobs API",
        "code": "adzuna",
        "adapter_class": "AdzunaAdapter",
        "is_enabled": True,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 20,
        "config": {},
    },
    {
        "name": "Live Indeed & LinkedIn Scraper",
        "code": "live_aggregator",
        "adapter_class": "LiveJobAggregatorAdapter",
        "is_enabled": False,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 15,
        "config": {},
    },
    {
        "name": "Local Mock Career Portal (Testing Only)",
        "code": "mock_portal",
        "adapter_class": "MockPortalAdapter",
        "is_enabled": False,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 60,
        "config": {},
    },
]


def seed_default_sources_if_empty(db: Session) -> None:
    """Ensures default permitted job sources exist in the database."""
    for s in DEFAULT_SOURCES:
        existing = db.query(JobSource).filter(JobSource.code == s["code"]).first()
        if not existing:
            src = JobSource(
                id=uuid.uuid4(),
                name=s["name"],
                code=s["code"],
                adapter_class=s["adapter_class"],
                is_enabled=s["is_enabled"],
                permits_auto_apply=s["permits_auto_apply"],
                rate_limit_per_minute=s["rate_limit_per_minute"],
                config=s["config"],
            )
            db.add(src)
    db.commit()


def list_job_sources(db: Session) -> List[JobSource]:
    seed_default_sources_if_empty(db)
    return db.query(JobSource).order_by(JobSource.name).all()


def get_job_source_by_code(db: Session, code: str) -> JobSource:
    seed_default_sources_if_empty(db)
    source = db.query(JobSource).filter(JobSource.code == code.lower()).first()
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job source with code '{code}' not found",
        )
    return source


def get_job_source_by_id(db: Session, source_id: uuid.UUID) -> JobSource:
    source = db.query(JobSource).filter(JobSource.id == source_id).first()
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job source not found",
        )
    return source


def update_job_source(db: Session, source_id: uuid.UUID, data: JobSourceUpdate) -> JobSource:
    source = get_job_source_by_id(db, source_id)
    if data.is_enabled is not None:
        source.is_enabled = data.is_enabled
    if data.permits_auto_apply is not None:
        source.permits_auto_apply = data.permits_auto_apply
    db.commit()
    db.refresh(source)
    return source


def get_or_create_company(db: Session, name: str) -> Company:
    clean_name = name.strip()
    company = db.query(Company).filter(Company.name == clean_name).first()
    if not company:
        company = Company(
            id=uuid.uuid4(),
            name=clean_name,
        )
        db.add(company)
        db.flush()
    return company


def _normalize_external_id(raw_id: Any, fallback_url: str) -> str:
    """Ensure external_id is deterministic and fits within VARCHAR(255) on PostgreSQL."""
    raw = str(raw_id or "").strip()
    if not raw:
        return hashlib.sha256((fallback_url or "").encode("utf-8")).hexdigest()[:64]
    if len(raw) <= 255:
        return raw
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"{raw[:225]}_{digest}"


def upsert_jobs_batch(
    db: Session,
    fetched_items: List[Tuple[JobSource, Any]],
) -> Tuple[int, int, int, List[uuid.UUID]]:
    """
    Validate, deduplicate in memory, and batch-upsert fetched jobs in a single transaction.
    Eliminates N+1 company/job queries and prevents duplicate-URL conflicts across concurrent APIs.
    """
    unique_items: List[Tuple[JobSource, Any, str, str]] = []
    seen_canon = set()
    seen_src_ext = set()
    skipped_count = 0

    for source, payload in fetched_items:
        if source.code != "mock_portal" and not is_valid_external_job_url(payload.application_url):
            skipped_count += 1
            continue

        canon_url = payload.canonical_url or normalize_url(payload.application_url)
        safe_ext_id = _normalize_external_id(payload.external_id, canon_url)
        src_ext_key = (source.id, safe_ext_id)
        if canon_url in seen_canon or src_ext_key in seen_src_ext:
            continue

        seen_canon.add(canon_url)
        seen_src_ext.add(src_ext_key)
        unique_items.append((source, payload, canon_url, safe_ext_id))

    if not unique_items:
        return 0, 0, skipped_count, []

    canon_urls = [c for _, _, c, _ in unique_items]
    existing_jobs = db.query(Job).filter(Job.canonical_url.in_(canon_urls)).all()
    by_canon = {j.canonical_url: j for j in existing_jobs}

    # Resolve companies via in-session cache
    company_names = {(p.company_name or "Unknown Company").strip()[:255] for _, p, _, _ in unique_items}
    existing_companies = db.query(Company).filter(Company.name.in_(list(company_names))).all() if company_names else []
    company_cache = {c.name: c for c in existing_companies}

    new_count = 0
    updated_count = 0
    touched_jobs: List[Job] = []

    for source, p, canon_url, safe_ext_id in unique_items:
        existing = by_canon.get(canon_url)
        if not existing:
            existing = (
                db.query(Job)
                .filter((Job.source_id == source.id) & (Job.external_id == safe_ext_id))
                .first()
            )

        clean_company = (p.company_name or "Unknown Company").strip()[:255]
        company = company_cache.get(clean_company)
        if not company:
            company = Company(id=uuid.uuid4(), name=clean_company)
            db.add(company)
            db.flush()
            company_cache[clean_company] = company

        safe_title = (p.title or "Role").strip()[:255]
        safe_location = (p.location or "Remote").strip()[:255]
        safe_emp_type = str(p.employment_type).strip()[:50] if p.employment_type else None
        safe_exp_level = str(p.experience_level).strip()[:50] if p.experience_level else None
        safe_currency = str(p.currency).strip()[:10] if p.currency else None

        if existing:
            existing.title = safe_title
            existing.description = p.description
            existing.location = safe_location
            existing.is_remote = p.is_remote
            existing.skills_required = p.skills_required or existing.skills_required
            existing.is_active = True
            if p.salary_min:
                existing.salary_min = p.salary_min
            if p.salary_max:
                existing.salary_max = p.salary_max
            updated_count += 1
            touched_jobs.append(existing)
        else:
            new_job = Job(
                id=uuid.uuid4(),
                source_id=source.id,
                external_id=safe_ext_id,
                company_id=company.id,
                company_name=company.name,
                title=safe_title,
                description=p.description,
                raw_payload=p.raw_payload,
                location=safe_location,
                is_remote=p.is_remote,
                employment_type=safe_emp_type,
                experience_level=safe_exp_level,
                salary_min=p.salary_min,
                salary_max=p.salary_max,
                currency=safe_currency,
                skills_required=p.skills_required,
                application_url=p.application_url,
                canonical_url=canon_url,
                posted_at=p.posted_at,
                is_active=True,
            )
            db.add(new_job)
            by_canon[canon_url] = new_job
            new_count += 1
            touched_jobs.append(new_job)

    db.commit()
    return new_count, updated_count, skipped_count, [j.id for j in touched_jobs if j.id]


async def ingest_jobs_from_source(
    db: Session,
    source: JobSource,
    search_query: str = "Python",
    location: Optional[str] = None,
    posted_within_days: Optional[int] = None,
    remote_only: bool = False,
) -> JobSyncResponse:
    """
    Fetch raw listings via a single adapter, deduplicate against existing records,
    and upsert in one transaction.
    """
    adapter = get_source_adapter(source.code, config=source.config)
    fetched_payloads = await adapter.fetch_jobs(
        search_term=search_query,
        location=location,
        posted_within_days=posted_within_days,
        remote_only=remote_only,
    )
    new_count, updated_count, skipped_count, touched_ids = upsert_jobs_batch(
        db=db,
        fetched_items=[(source, p) for p in fetched_payloads],
    )
    return JobSyncResponse(
        status="completed",
        source_code=source.code,
        total_fetched=len(fetched_payloads),
        new_jobs=new_count,
        updated_jobs=updated_count,
        skipped_jobs=skipped_count,
        touched_job_ids=touched_ids,
    )


def _normalize_dedup_text(value: Optional[str]) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", (value or "").lower())).strip()


def _job_fingerprint(company_name: Optional[str], title: Optional[str]) -> Optional[Tuple[str, str]]:
    """Build normalized (company, title) key to eliminate cross-source and cross-run duplicates."""
    c_norm = _normalize_dedup_text(company_name)
    t_norm = _normalize_dedup_text(title)
    if not c_norm or not t_norm or c_norm in {"unknown", "unknown company", "unlock employer"}:
        return None
    return (c_norm, t_norm)


def _load_user_seen_keys(db: Session, user_id: uuid.UUID) -> Tuple[Set[str], Set[Tuple[str, str]]]:
    """Collect canonical URLs and (company, title) fingerprints already matched or applied by this user."""
    seen_urls: Set[str] = set()
    seen_fps: Set[Tuple[str, str]] = set()
    rows = (
        db.query(Job.canonical_url, Job.company_name, Job.title)
        .outerjoin(JobMatch, and_(JobMatch.job_id == Job.id, JobMatch.user_profile_id == user_id))
        .outerjoin(Application, and_(Application.job_id == Job.id, Application.user_profile_id == user_id))
        .filter(or_(JobMatch.id.isnot(None), Application.id.isnot(None)))
        .all()
    )
    for canon_url, company_name, title in rows:
        if canon_url:
            seen_urls.add(canon_url)
        fp = _job_fingerprint(company_name, title)
        if fp:
            seen_fps.add(fp)
    return seen_urls, seen_fps


async def discover_and_ingest_concurrent(
    db: Session,
    sources: List[JobSource],
    search_terms: List[str],
    locations: List[Optional[str]],
    posted_within_days: Optional[int] = None,
    remote_only: bool = False,
    onsite_only: bool = False,
    experience_levels: Optional[List[str]] = None,
    user: Optional[UserProfile] = None,
    pref: Optional[Any] = None,
    planned_waves: Optional[List[List[Tuple[JobSource, str, Optional[str]]]]] = None,
    max_qualified_limit: int = 25,
    max_concurrency: int = 3,
    per_call_timeout: float = 45.0,
    on_wave_progress: Optional[Callable[[int, int, int, int], None]] = None,
    on_funnel_update: Optional[Callable[[Dict[str, Any]], None]] = None,
    should_stop: Optional[Callable[[], bool]] = None,
    rejection_breakdown: Optional[Dict[str, int]] = None,
) -> Tuple[int, int, int, List[uuid.UUID]]:
    """
    Execute budgeted API waves concurrently with early-stopping once `max_qualified_limit`
    validated jobs are collected. Deduplicates in memory, ranks by match score descending,
    and persists AT MOST `max_qualified_limit` best-matching jobs into the database.
    """
    import asyncio
    import logging

    log = logging.getLogger(__name__)
    semaphore = asyncio.Semaphore(max_concurrency)

    async def _bounded_fetch(src: JobSource, term: str, loc: Optional[str]):
        adapter = get_source_adapter(src.code, config=src.config)
        async with semaphore:
            items = await asyncio.wait_for(
                adapter.fetch_jobs(
                    search_term=term,
                    location=loc,
                    posted_within_days=posted_within_days,
                    remote_only=remote_only,
                    experience_levels=experience_levels,
                ),
                timeout=per_call_timeout,
            )
        raw_attr = getattr(adapter, "last_raw_count", None)
        raw_count = raw_attr if type(raw_attr) is int and raw_attr >= len(items or []) else len(items or [])
        bd_attr = getattr(adapter, "last_filter_breakdown", None)
        adapter_bd = dict(bd_attr) if isinstance(bd_attr, dict) else {}
        return items, raw_count, adapter_bd

    if planned_waves is None:
        flat_wave: List[Tuple[JobSource, str, Optional[str]]] = []
        for src in sources:
            if onsite_only and src.code in ("remotive", "remoteok"):
                continue
            for term in search_terms:
                for loc in locations:
                    flat_wave.append((src, term, loc))
        waves = [flat_wave] if flat_wave else []
    else:
        waves = [w for w in planned_waves if w]

    if not waves:
        return 0, 0, 0, []

    validator_fn = None
    if user is not None and pref is not None:
        from backend.app.services.matching_engine import validate_fetched_payload_for_candidate
        validator_fn = validate_fetched_payload_for_candidate

    scored_qualified: List[Tuple[float, JobSource, Any]] = []
    if user is not None:
        seen_canon, seen_fps = _load_user_seen_keys(db, user.id)
    else:
        seen_canon, seen_fps = set(), set()
    total_fetched = 0
    rejected_count = 0
    stats = rejection_breakdown if rejection_breakdown is not None else {}

    def _bump(key: str) -> None:
        stats[key] = stats.get(key, 0) + 1

    total_planned_calls = sum(len(w) for w in waves)
    completed_calls = 0

    async def _tagged_fetch(src: JobSource, term: str, loc: Optional[str]):
        res, raw_count, adapter_bd = await _bounded_fetch(src, term, loc)
        return src, term, loc, res, raw_count, adapter_bd

    for wave_idx, wave in enumerate(waves, start=1):
        if should_stop is not None and should_stop():
            break  # Halted by user between waves
        strong_so_far = sum(1 for sc, _, _ in scored_qualified if sc >= 80.0)
        if strong_so_far >= max_qualified_limit or len(scored_qualified) >= max_qualified_limit * 2:
            break  # Early stop only once strong (>=80%) quota is filled or 2x qualified pool is available

        pending_tasks = [asyncio.create_task(_tagged_fetch(src, term, loc)) for src, term, loc in wave]
        wave_fetched = 0

        for fut in asyncio.as_completed(pending_tasks):
            if should_stop is not None and should_stop():
                for t in pending_tasks:
                    if not t.done():
                        t.cancel()
                break

            try:
                src, term, loc, res, raw_count, adapter_bd = await fut
            except Exception as exc:
                completed_calls += 1
                log.warning(f"Concurrent fetch failed/timed out in wave {wave_idx}: {exc}")
                continue

            completed_calls += 1
            batch_count = len(res) if res else 0
            api_raw_total = max(batch_count, raw_count)
            adapter_dropped = max(0, api_raw_total - batch_count)
            if api_raw_total > 0:
                wave_fetched += api_raw_total
                total_fetched += api_raw_total
            if adapter_dropped > 0:
                rejected_count += adapter_dropped
                accounted = 0
                for k, v in adapter_bd.items():
                    if isinstance(v, int) and v > 0:
                        stats[k] = stats.get(k, 0) + v
                        accounted += v
                leftover = max(0, adapter_dropped - accounted)
                if leftover > 0:
                    stats["other_gate"] = stats.get("other_gate", 0) + leftover

            if res:
                for payload in res:
                    canon_url = payload.canonical_url or normalize_url(payload.application_url)
                    if canon_url in seen_canon:
                        _bump("duplicate_or_seen")
                        continue
                    fp = _job_fingerprint(getattr(payload, "company_name", None), getattr(payload, "title", None))
                    if fp and fp in seen_fps:
                        _bump("duplicate_or_seen")
                        continue

                    if validator_fn is not None:
                        is_qualified, match_score, reject_reason = validator_fn(user, pref, src.code, src.id, payload)
                        if not is_qualified:
                            rejected_count += 1
                            r_low = (reject_reason or "").lower()
                            if "below threshold" in r_low:
                                _bump("below_min_score")
                            elif "experience" in r_low or "senior" in r_low or "fresher" in r_low:
                                _bump("experience_mismatch")
                            elif "location" in r_low or "remote" in r_low:
                                _bump("location_or_work_mode")
                            elif "older than" in r_low:
                                _bump("expired_date")
                            elif "role" in r_low:
                                _bump("role_mismatch")
                            else:
                                _bump("other_gate")
                            continue
                    else:
                        match_score = 0.0

                    seen_canon.add(canon_url)
                    if fp:
                        seen_fps.add(fp)
                    scored_qualified.append((match_score, src, payload))

            if on_funnel_update is not None:
                on_funnel_update(
                    {
                        "wave": wave_idx,
                        "total_waves": len(waves),
                        "completed_calls": completed_calls,
                        "total_calls": total_planned_calls,
                        "source": src.code,
                        "query": term,
                        "location": loc,
                        "batch_fetched": api_raw_total,
                        "total_fetched": total_fetched,
                        "duplicates_skipped": stats.get("duplicate_or_seen", 0),
                        "rejected_in_memory": rejected_count,
                        "qualified_so_far": len(scored_qualified),
                        "rejection_breakdown": dict(stats),
                    }
                )

        if on_wave_progress is not None:
            on_wave_progress(wave_idx, len(waves), wave_fetched, len(scored_qualified))

    # Rank by highest CV match score descending and enforce hard Top-N result limit
    scored_qualified.sort(key=lambda item: item[0], reverse=True)
    capped_items = [(src, payload) for _, src, payload in scored_qualified[:max_qualified_limit]]
    trimmed_overflow = max(0, len(scored_qualified) - len(capped_items))
    if trimmed_overflow > 0:
        stats["trimmed_overflow"] = trimmed_overflow

    new_count, _, skipped_invalid, touched_ids = upsert_jobs_batch(db=db, fetched_items=capped_items)
    return total_fetched, new_count, rejected_count + skipped_invalid + trimmed_overflow, touched_ids


def _apply_job_filters(
    q,
    is_remote: Optional[bool] = None,
    source_id: Optional[uuid.UUID] = None,
    role: Optional[str] = None,
    location: Optional[str] = None,
    posted_within_days: Optional[int] = None,
    query: Optional[str] = None,
):
    """Apply shared job listing search and freshness filters to a SQLAlchemy query."""
    if is_remote is not None:
        q = q.filter(Job.is_remote == is_remote)
    if source_id:
        q = q.filter(Job.source_id == source_id)
    if role:
        q = q.filter(Job.title.ilike(f"%{role}%"))
    if location:
        q = q.filter(Job.location.ilike(f"%{location}%"))
    if posted_within_days is not None and posted_within_days > 0:
        from datetime import datetime, timezone, timedelta
        cutoff = datetime.now(timezone.utc) - timedelta(days=posted_within_days)
        q = q.filter(Job.posted_at >= cutoff)
    if query:
        q = q.filter(
            or_(
                Job.title.ilike(f"%{query}%"),
                Job.company_name.ilike(f"%{query}%"),
                Job.description.ilike(f"%{query}%"),
                Job.location.ilike(f"%{query}%"),
            )
        )
    return q


def _attach_user_match_context(
    job_item: Job,
    match_item: Optional[JobMatch],
    app_item: Optional[Application],
    saved_item: Optional[SavedJob] = None,
) -> Job:
    """Attach transient match evaluation, application, and bookmark state onto a Job instance."""
    job_item.match_score = match_item.overall_score if match_item else 0.0
    job_item.eligibility_passed = match_item.eligibility_passed if match_item else None
    job_item.decision_reasons = match_item.decision_reasons if match_item else []
    job_item.matched_skills = match_item.matched_skills if match_item else []
    job_item.missing_skills = match_item.missing_skills if match_item else []
    job_item.score_breakdown = match_item.score_breakdown if match_item else {}
    job_item.validation_steps = (
        (match_item.eligibility_details or {}).get("validation_steps", [])
        if match_item else []
    )
    job_item.is_applied = bool(app_item)
    job_item.is_saved = bool(saved_item)
    return job_item


def list_jobs(
    db: Session,
    user: Optional[UserProfile] = None,
    page: int = 1,
    size: int = 20,
    is_remote: Optional[bool] = None,
    role: Optional[str] = None,
    query: Optional[str] = None,
    source_id: Optional[uuid.UUID] = None,
    location: Optional[str] = None,
    min_score: Optional[float] = None,
    posted_within_days: Optional[int] = None,
    validated_only: bool = False,
    saved_only: bool = False,
    sort_by: str = "match_score",
) -> Tuple[List[Job], int, int]:
    """
    Retrieve jobs with pagination, filters, and matching-order ranking.
    When validated_only=True, strictly filters to non-mock jobs passing
    all 3 validation layers (eligibility_passed=True) and user's min_match_score.
    """
    if user:
        q = (
            db.query(Job, JobMatch, Application, SavedJob)
            .options(joinedload(Job.source))
            .join(JobSource, JobSource.id == Job.source_id)
            .outerjoin(JobMatch, and_(JobMatch.job_id == Job.id, JobMatch.user_profile_id == user.id))
            .outerjoin(Application, and_(Application.job_id == Job.id, Application.user_profile_id == user.id))
            .outerjoin(SavedJob, and_(SavedJob.job_id == Job.id, SavedJob.user_profile_id == user.id))
            .filter(Job.is_active == True)
        )

        if saved_only:
            q = q.filter(SavedJob.id.isnot(None))

        if validated_only:
            from backend.app.services.preference_service import get_or_create_preferences
            pref = get_or_create_preferences(db, user.id)
            threshold = min_score if min_score is not None else float(pref.min_match_score or 0)
            q = q.filter(
                JobSource.code != "mock_portal",
                JobMatch.eligibility_passed == True,
                JobMatch.overall_score >= threshold,
            )
        elif min_score is not None:
            q = q.filter(JobMatch.overall_score >= min_score)

        q = _apply_job_filters(
            q,
            is_remote=is_remote,
            source_id=source_id,
            role=role,
            location=location,
            posted_within_days=posted_within_days,
            query=query,
        )

        offset = (page - 1) * size
        if sort_by == "match_score":
            q = q.order_by(JobMatch.overall_score.desc().nullslast(), JobMatch.created_at.desc().nullslast(), Job.created_at.desc())
        else:
            q = q.order_by(desc(Job.created_at))

        if validated_only:
            all_rows = q.all()
            unique_items = []
            seen_urls: Set[str] = set()
            seen_fps: Set[Tuple[str, str]] = set()
            for job_item, match_item, app_item, saved_item in all_rows:
                canon = job_item.canonical_url
                if canon and canon in seen_urls:
                    continue
                fp = _job_fingerprint(job_item.company_name, job_item.title)
                if fp and fp in seen_fps:
                    continue
                if canon:
                    seen_urls.add(canon)
                if fp:
                    seen_fps.add(fp)
                unique_items.append(_attach_user_match_context(job_item, match_item, app_item, saved_item))

            total = len(unique_items)
            pages = math.ceil(total / size) if total > 0 else 1
            return unique_items[offset : offset + size], total, pages

        total = q.count()
        pages = math.ceil(total / size) if total > 0 else 1
        results = q.offset(offset).limit(size).all()
        items = [
            _attach_user_match_context(job_item, match_item, app_item, saved_item)
            for job_item, match_item, app_item, saved_item in results
        ]
        return items, total, pages

    q = db.query(Job).options(joinedload(Job.source)).filter(Job.is_active == True)
    q = _apply_job_filters(
        q,
        is_remote=is_remote,
        source_id=source_id,
        role=role,
        location=location,
        posted_within_days=posted_within_days,
        query=query,
    )
    total = q.count()
    pages = math.ceil(total / size) if total > 0 else 1
    offset = (page - 1) * size
    items = q.order_by(desc(Job.created_at)).offset(offset).limit(size).all()
    for job in items:
        _attach_user_match_context(job, None, None, None)

    return items, total, pages


def get_job_by_id(db: Session, job_id: uuid.UUID, user: Optional[UserProfile] = None) -> Job:
    job = db.query(Job).options(joinedload(Job.source)).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job listing not found",
        )
    if user:
        match = db.query(JobMatch).filter(JobMatch.job_id == job_id, JobMatch.user_profile_id == user.id).first()
        app = db.query(Application).filter(Application.job_id == job_id, Application.user_profile_id == user.id).first()
        saved = db.query(SavedJob).filter(SavedJob.job_id == job_id, SavedJob.user_profile_id == user.id).first()
        return _attach_user_match_context(job, match, app, saved)
    return _attach_user_match_context(job, None, None, None)


def set_job_bookmark(
    db: Session,
    user: UserProfile,
    job_id: uuid.UUID,
    saved: Optional[bool] = None,
) -> bool:
    """Save or unsave a job bookmark for the authenticated user."""
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job listing not found",
        )

    existing = (
        db.query(SavedJob)
        .filter(SavedJob.job_id == job_id, SavedJob.user_profile_id == user.id)
        .first()
    )
    target_state = (not bool(existing)) if saved is None else bool(saved)

    if target_state and not existing:
        db.add(SavedJob(id=uuid.uuid4(), job_id=job_id, user_profile_id=user.id))
        db.commit()
    elif not target_state and existing:
        db.delete(existing)
        db.commit()

    return target_state
