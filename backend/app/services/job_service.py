import uuid
import math
import logging
from typing import Optional, List, Dict, Any, Tuple
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, desc, func, and_
from fastapi import HTTPException, status
from backend.app.models.job import Job, JobSource, Company
from backend.app.models.job_match import JobMatch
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
        "is_enabled": True,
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
        "is_enabled": True,
        "permits_auto_apply": False,
        "rate_limit_per_minute": 20,
        "config": {},
    },
    {
        "name": "Arbeitnow Official Feed",
        "code": "arbeitnow",
        "adapter_class": "ArbeitnowAdapter",
        "is_enabled": True,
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
        "is_enabled": True,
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


async def ingest_jobs_from_source(
    db: Session,
    source: JobSource,
    search_query: str = "Python",
    location: Optional[str] = None,
    posted_within_days: Optional[int] = None,
    remote_only: bool = False,
) -> JobSyncResponse:
    """
    Fetches raw listings via adapter, deduplicates against existing records,
    and upserts into the database.
    """
    adapter = get_source_adapter(source.code, config=source.config)
    fetched_payloads = await adapter.fetch_jobs(
        search_term=search_query,
        location=location,
        posted_within_days=posted_within_days,
        remote_only=remote_only,
    )

    new_count = 0
    updated_count = 0
    skipped_count = 0

    for p in fetched_payloads:
        if source.code != "mock_portal" and not is_valid_external_job_url(p.application_url):
            skipped_count += 1
            continue

        canon_url = p.canonical_url or normalize_url(p.application_url)

        # Duplicate check: by canonical URL or (source_id, external_id)
        existing = (
            db.query(Job)
            .filter(
                or_(
                    Job.canonical_url == canon_url,
                    (Job.source_id == source.id) & (Job.external_id == p.external_id),
                )
            )
            .first()
        )

        company = get_or_create_company(db, p.company_name)

        if existing:
            # Update existing listing status and fields
            existing.title = p.title
            existing.description = p.description
            existing.location = p.location
            existing.is_remote = p.is_remote
            existing.skills_required = p.skills_required or existing.skills_required
            existing.is_active = True
            if p.salary_min:
                existing.salary_min = p.salary_min
            if p.salary_max:
                existing.salary_max = p.salary_max
            updated_count += 1
        else:
            # Insert new job
            new_job = Job(
                id=uuid.uuid4(),
                source_id=source.id,
                external_id=p.external_id,
                company_id=company.id,
                company_name=company.name,
                title=p.title,
                description=p.description,
                raw_payload=p.raw_payload,
                location=p.location,
                is_remote=p.is_remote,
                employment_type=p.employment_type,
                experience_level=p.experience_level,
                salary_min=p.salary_min,
                salary_max=p.salary_max,
                currency=p.currency,
                skills_required=p.skills_required,
                application_url=p.application_url,
                canonical_url=canon_url,
                posted_at=p.posted_at,
                is_active=True,
            )
            db.add(new_job)
            new_count += 1

    db.commit()

    return JobSyncResponse(
        status="completed",
        source_code=source.code,
        total_fetched=len(fetched_payloads),
        new_jobs=new_count,
        updated_jobs=updated_count,
        skipped_jobs=skipped_count,
    )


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
    sort_by: str = "match_score",
) -> Tuple[List[Job], int, int]:
    """
    Retrieve jobs with pagination, filters, and matching-order ranking.
    When validated_only=True, strictly filters to non-mock jobs passing
    all 3 validation layers (eligibility_passed=True) and user's min_match_score.
    """
    if user:
        q = (
            db.query(Job, JobMatch, Application)
            .options(joinedload(Job.source))
            .join(JobSource, JobSource.id == Job.source_id)
            .outerjoin(JobMatch, and_(JobMatch.job_id == Job.id, JobMatch.user_profile_id == user.id))
            .outerjoin(Application, and_(Application.job_id == Job.id, Application.user_profile_id == user.id))
            .filter(Job.is_active == True)
        )

        if validated_only:
            from backend.app.services.preference_service import get_or_create_preferences
            pref = get_or_create_preferences(db, user.id)
            threshold = min_score if min_score is not None else float(pref.min_match_score or 0)
            q = q.filter(
                JobSource.code != "mock_portal",
                JobMatch.eligibility_passed == True,
                JobMatch.overall_score >= threshold,
            )

        if is_remote is not None:
            q = q.filter(Job.is_remote == is_remote)

        if source_id:
            q = q.filter(Job.source_id == source_id)

        if role:
            q = q.filter(Job.title.ilike(f"%{role}%"))

        if location:
            q = q.filter(Job.location.ilike(f"%{location}%"))

        if min_score is not None and not validated_only:
            q = q.filter(JobMatch.overall_score >= min_score)

        if posted_within_days is not None and posted_within_days > 0:
            from datetime import datetime, timezone, timedelta
            cutoff = datetime.now(timezone.utc) - timedelta(days=posted_within_days)
            q = q.filter(Job.posted_at >= cutoff)

        if query:
            search_filter = or_(
                Job.title.ilike(f"%{query}%"),
                Job.company_name.ilike(f"%{query}%"),
                Job.description.ilike(f"%{query}%"),
                Job.location.ilike(f"%{query}%"),
            )
            q = q.filter(search_filter)

        total = q.count()
        pages = math.ceil(total / size) if total > 0 else 1
        offset = (page - 1) * size

        if sort_by == "match_score":
            q = q.order_by(JobMatch.overall_score.desc().nullslast(), Job.created_at.desc())
        else:
            q = q.order_by(desc(Job.created_at))

        results = q.offset(offset).limit(size).all()

        items = []
        for job_item, match_item, app_item in results:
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
            job_item.is_applied = True if app_item else False
            items.append(job_item)

        return items, total, pages

    # Fallback for unauthenticated or generic listing
    q = db.query(Job).options(joinedload(Job.source)).filter(Job.is_active == True)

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
        search_filter = or_(
            Job.title.ilike(f"%{query}%"),
            Job.company_name.ilike(f"%{query}%"),
            Job.description.ilike(f"%{query}%"),
            Job.location.ilike(f"%{query}%"),
        )
        q = q.filter(search_filter)

    total = q.count()
    pages = math.ceil(total / size) if total > 0 else 1
    offset = (page - 1) * size
    items = q.order_by(desc(Job.created_at)).offset(offset).limit(size).all()
    for job in items:
        job.match_score = 0.0
        job.decision_reasons = []
        job.matched_skills = []
        job.is_applied = False

    return items, total, pages


def get_job_by_id(db: Session, job_id: uuid.UUID, user: Optional[UserProfile] = None) -> Job:
    job = db.query(Job).options(joinedload(Job.source)).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job listing not found",
        )
    if user:
        match = db.query(JobMatch).filter(JobMatch.job_id == job_id, JobMatch.user_profile_id == user.id).first()
        app = db.query(Application).filter(Application.job_id == job_id, Application.user_profile_id == user.id).first()
        job.match_score = match.overall_score if match else 0.0
        job.eligibility_passed = match.eligibility_passed if match else None
        job.decision_reasons = match.decision_reasons if match else []
        job.matched_skills = match.matched_skills if match else []
        job.missing_skills = match.missing_skills if match else []
        job.score_breakdown = match.score_breakdown if match else {}
        job.validation_steps = (
            (match.eligibility_details or {}).get("validation_steps", [])
            if match else []
        )
        job.is_applied = True if app else False
    else:
        job.match_score = 0.0
        job.decision_reasons = []
        job.matched_skills = []
        job.is_applied = False
    return job
