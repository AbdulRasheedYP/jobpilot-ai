import uuid
import math
import logging
from datetime import datetime, timezone
from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import desc
from fastapi import HTTPException, status
from backend.app.models.agent_event import AgentRun, AgentEvent
from backend.app.models.enums import AgentRunStatus, ApplicationStatus
from backend.app.models.job import Job, JobSource
from backend.app.models.job_match import JobMatch
from backend.app.models.application import Application
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.schemas.agent import DashboardKPIResponse
from backend.app.services.preference_service import get_or_create_preferences
from backend.app.services.job_service import ingest_jobs_from_source
from backend.app.services.matching_engine import batch_evaluate_jobs
from backend.app.services.application_service import prepare_application_for_job
from backend.app.services.auto_apply_service import run_batch_auto_apply

logger = logging.getLogger(__name__)

SOURCE_PRIORITY = {
    "jsearch": 0,
    "serpapi": 1,
    "adzuna": 2,
    "remotive": 3,
    "remoteok": 4,
    "arbeitnow": 5,
    "live_aggregator": 6,
}


def log_event(
    db: Session,
    run_id: uuid.UUID,
    stage: str,
    event_type: str,
    message: str,
    payload: Optional[Dict[str, Any]] = None,
) -> AgentEvent:
    """Persist an auditable stage event for an agent execution run."""
    event = AgentEvent(
        id=uuid.uuid4(),
        agent_run_id=run_id,
        stage=stage,
        event_type=event_type,
        message=message,
        payload=payload or {},
    )
    db.add(event)
    db.commit()
    return event


SENIORITY_WORDS = {
    "intern", "trainee", "fresher", "entry", "junior", "jr",
    "associate", "mid", "senior", "sr", "lead", "principal", "manager", "director", "head",
}


def build_targeted_api_queries(
    target_roles: List[str],
    cv_skills: Optional[List[str]] = None,
    experience_levels: Optional[List[str]] = None,
    max_queries: int = 6,
) -> List[str]:
    """
    Build targeted search queries BEFORE calling external job APIs by combining:
    1. Configured Target Roles
    2. Top verified CV technical skills (sharpening generic titles like 'Backend Developer')
    3. Entry-level seniority qualifiers when candidate seeks fresher/junior roles only
    """
    clean_roles = [r.strip() for r in (target_roles or []) if r and r.strip()]
    clean_skills = [
        str(s).strip()
        for s in (cv_skills or [])
        if isinstance(s, str) and len(s.strip()) >= 2
    ]
    levels = {str(lvl).strip().lower() for lvl in (experience_levels or []) if lvl}
    entry_only = bool(levels) and levels.issubset({"fresher", "intern", "trainee", "junior"}) and not (levels & {"mid", "senior", "lead"})

    queries: List[str] = []
    seen = set()

    def _add_query(q: str) -> None:
        norm = " ".join(q.split())
        key = norm.lower()
        if norm and key not in seen:
            seen.add(key)
            queries.append(norm)

    top_skill = clean_skills[0] if clean_skills else None
    entry_prefix = "Fresher" if levels == {"fresher"} else "Junior"

    for role in clean_roles[:4]:
        _add_query(role)
        role_lower = role.lower()
        role_tokens = set(role_lower.replace("/", " ").split())

        if top_skill and top_skill.lower() not in role_lower:
            _add_query(f"{role} {top_skill}")

        if entry_only and not (role_tokens & SENIORITY_WORDS):
            _add_query(f"{entry_prefix} {role}")

    return queries[:max_queries]


def validate_agent_search_criteria(pref: JobPreference) -> Tuple[List[str], List[str], List[str]]:
    """Single source of truth enforcing required search inputs before scanning job APIs."""
    clean_roles = [r.strip() for r in (pref.target_roles or []) if r and r.strip()]
    if not clean_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target Roles are required to start the agent cycle. Please add at least one target role in Search Settings.",
        )

    clean_locations = [c.strip() for c in (pref.target_countries or []) if c and c.strip()]
    if not clean_locations:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target Search Locations are required to start the agent cycle. Please add at least one location in Search Settings.",
        )

    allowed_modes = [m.lower() for m in (pref.work_modes or []) if m and m.strip()]
    if not allowed_modes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Allowed Work Modes are required. Please select at least one work mode in Search Settings.",
        )

    return clean_roles, clean_locations, allowed_modes


def create_agent_run(db: Session, user: UserProfile) -> AgentRun:
    """Initialize and persist a new RUNNING agent session."""
    run = AgentRun(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        status=AgentRunStatus.RUNNING,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    log_event(db, run.id, "INIT", "RUN_STARTED", f"Agent run {run.id} initiated.")
    return run


def _fail_run(db: Session, run: AgentRun, message: str, stage: str = "INIT") -> None:
    """Mark an agent run FAILED cleanly using the persisted error_summary column."""
    run.status = AgentRunStatus.FAILED
    run.error_summary = message
    run.finished_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(run)
    log_event(db, run.id, stage, "RUN_FAILED", message)


async def _run_discovery_stage(
    db: Session,
    run: AgentRun,
    user: UserProfile,
    pref: JobPreference,
    clean_roles: List[str],
    clean_locations: List[str],
    allowed_modes: List[str],
    cycle_limit: int,
) -> List[uuid.UUID]:
    """Stage 1: Build CV-and-criteria API queries and scan enabled real/paid job APIs."""
    search_terms = build_targeted_api_queries(
        target_roles=clean_roles,
        cv_skills=user.skills or [],
        experience_levels=pref.experience_levels or [],
    )
    top_skills_preview = ", ".join((user.skills or [])[:3]) or "none listed"
    levels_preview = ", ".join(pref.experience_levels or []) or "any"

    log_event(
        db,
        run.id,
        "DISCOVERY",
        "DISCOVERY_STARTED",
        (
            f"Querying live APIs using {len(search_terms)} targeted queries "
            f"(roles + CV skills [{top_skills_preview}] + level [{levels_preview}]) "
            f"across {len(clean_locations)} location(s)..."
        ),
        {"queries": search_terms, "locations": clean_locations[:3], "experience_levels": pref.experience_levels or []},
    )
    sources = (
        db.query(JobSource)
        .filter(JobSource.is_enabled == True, JobSource.code != "mock_portal")
        .all()
    )
    sources = sorted(sources, key=lambda s: SOURCE_PRIORITY.get(s.code, 99))

    locations_to_scan = clean_locations[:3] if clean_locations else [None]
    remote_only = allowed_modes == ["remote"]
    onsite_only = "remote" not in allowed_modes
    freshness_days = getattr(pref, "posted_within_days", None)
    fetch_cap = cycle_limit * 4

    new_jobs = 0
    total_fetched = 0
    touched_job_ids: List[uuid.UUID] = []
    for src in sources:
        if onsite_only and src.code in ("remotive", "remoteok"):
            continue
        if total_fetched >= fetch_cap:
            break
        for term in search_terms:
            for loc in locations_to_scan:
                if total_fetched >= fetch_cap:
                    break
                try:
                    sync_res = await ingest_jobs_from_source(
                        db=db,
                        source=src,
                        search_query=term,
                        location=loc,
                        posted_within_days=freshness_days,
                        remote_only=remote_only,
                    )
                    new_jobs += sync_res.new_jobs
                    total_fetched += sync_res.total_fetched
                    touched_job_ids.extend(getattr(sync_res, "touched_job_ids", []) or [])
                except Exception as e:
                    logger.error(f"Discovery error on {src.code} ({term}/{loc}): {e}")

    run.jobs_discovered = new_jobs
    db.commit()
    log_event(
        db,
        run.id,
        "DISCOVERY",
        "DISCOVERY_COMPLETED",
        f"Scanned live sources: {total_fetched} real listings fetched, {new_jobs} new jobs stored.",
        {"new_jobs": new_jobs, "total_fetched": total_fetched, "touched_count": len(touched_job_ids)},
    )
    return touched_job_ids


def _run_matching_stage(
    db: Session,
    run: AgentRun,
    user: UserProfile,
    cycle_limit: int,
    priority_job_ids: Optional[List[uuid.UUID]] = None,
) -> None:
    """Stage 2: Execute deterministic 3-layer validation and CV match scoring."""
    log_event(
        db,
        run.id,
        "MATCHING",
        "MATCHING_STARTED",
        "Running 3-layer validation (Search Criteria -> Profile Fit -> CV Match Score)...",
    )
    evaluated, eligible, strong = batch_evaluate_jobs(
        db=db,
        user=user,
        limit=max(cycle_limit * 8, 250),
        force_reevaluate=True,
        priority_job_ids=priority_job_ids,
    )
    run.jobs_matched = eligible
    db.commit()
    log_event(
        db,
        run.id,
        "MATCHING",
        "MATCHING_COMPLETED",
        f"Evaluated {evaluated} active jobs: {eligible} passed all validation gates, {strong} strong matches (>=80%).",
        {"evaluated": evaluated, "eligible": eligible, "strong": strong},
    )


async def _run_prepare_and_apply_stages(
    db: Session,
    run: AgentRun,
    user: UserProfile,
    pref: JobPreference,
    cycle_limit: int,
) -> None:
    """Stages 3 & 4: Prepare applications and run auto-apply when explicitly enabled."""
    log_event(db, run.id, "PREPARATION", "PREP_STARTED", "Preparing tailored application notes for validated matches...")
    matches = (
        db.query(JobMatch)
        .filter(
            JobMatch.user_profile_id == user.id,
            JobMatch.eligibility_passed == True,
            JobMatch.overall_score >= pref.min_match_score,
        )
        .limit(cycle_limit)
        .all()
    )

    prep_count = 0
    for m in matches:
        existing_app = (
            db.query(Application)
            .filter(Application.job_id == m.job_id, Application.user_profile_id == user.id)
            .first()
        )
        if not existing_app:
            try:
                await prepare_application_for_job(db=db, user=user, job_id=m.job_id)
                prep_count += 1
            except Exception as e:
                logger.error(f"Prep error for job {m.job_id}: {e}")

    run.applications_prepared = prep_count
    db.commit()
    log_event(db, run.id, "PREPARATION", "PREP_COMPLETED", f"Prepared {prep_count} applications.")

    if pref.auto_apply_enabled:
        log_event(db, run.id, "AUTO_APPLY", "AUTO_APPLY_STARTED", "Executing automated submissions where permitted...")
        apply_results = await run_batch_auto_apply(db=db, user=user, limit=pref.daily_application_limit)
        run.applications_submitted = apply_results["confirmed"]
        db.commit()
        log_event(
            db,
            run.id,
            "AUTO_APPLY",
            "AUTO_APPLY_COMPLETED",
            f"Submissions complete: {apply_results['confirmed']} confirmed, {apply_results['manual_action_required']} require user action.",
            apply_results,
        )


async def execute_agent_cycle(
    db: Session,
    run_id: uuid.UUID,
    user: UserProfile,
    run_type: str = "FULL_CYCLE",
    limit: Optional[int] = None,
) -> AgentRun:
    """Coordinate discovery, 3-layer validation matching, and optional application stages."""
    run = db.query(AgentRun).filter(AgentRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail="Agent run not found")

    pref = get_or_create_preferences(db, user.id)
    try:
        clean_roles, clean_locations, allowed_modes = validate_agent_search_criteria(pref)
    except HTTPException as exc:
        _fail_run(db, run, str(exc.detail), stage="INIT")
        raise

    cycle_limit = limit or 25
    priority_job_ids: List[uuid.UUID] = []
    try:
        if run_type in ["DISCOVERY", "FULL_CYCLE"]:
            priority_job_ids = await _run_discovery_stage(
                db, run, user, pref, clean_roles, clean_locations, allowed_modes, cycle_limit
            )

        if run_type in ["MATCHING", "FULL_CYCLE"]:
            _run_matching_stage(db, run, user, cycle_limit, priority_job_ids=priority_job_ids)

        if run_type == "APPLY" or (run_type == "FULL_CYCLE" and pref.auto_apply_enabled):
            await _run_prepare_and_apply_stages(db, run, user, pref, cycle_limit)

        run.status = AgentRunStatus.COMPLETED
        run.finished_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(run)
        log_event(db, run.id, "COMPLETED", "RUN_FINISHED", "Agent execution cycle completed successfully.")
    except Exception as e:
        logger.error(f"Agent run failed: {e}")
        _fail_run(db, run, f"Agent run encountered error: {e}", stage="ERROR")

    return run


async def start_validated_run(
    db: Session,
    user: UserProfile,
    run_type: str = "FULL_CYCLE",
    limit: int = 25,
) -> AgentRun:
    """Validate search criteria up front before persisting and running a cycle."""
    pref = get_or_create_preferences(db, user.id)
    validate_agent_search_criteria(pref)
    run = create_agent_run(db=db, user=user)
    return await execute_agent_cycle(
        db=db,
        run_id=run.id,
        user=user,
        run_type=run_type,
        limit=limit,
    )


def list_agent_runs(
    db: Session,
    user_id: uuid.UUID,
    page: int = 1,
    size: int = 20,
) -> Tuple[List[AgentRun], int, int]:
    q = db.query(AgentRun).filter(AgentRun.user_profile_id == user_id)
    total = q.count()
    pages = math.ceil(total / size) if total > 0 else 1
    offset = (page - 1) * size
    items = q.order_by(desc(AgentRun.started_at)).offset(offset).limit(size).all()
    return items, total, pages


def get_agent_run_by_id(db: Session, run_id: uuid.UUID, user_id: uuid.UUID) -> AgentRun:
    run = (
        db.query(AgentRun)
        .filter(AgentRun.id == run_id, AgentRun.user_profile_id == user_id)
        .first()
    )
    if not run:
        raise HTTPException(status_code=404, detail="Agent run not found")
    return run


def update_run_status(
    db: Session,
    run_id: uuid.UUID,
    user_id: uuid.UUID,
    new_status: AgentRunStatus,
) -> AgentRun:
    run = get_agent_run_by_id(db, run_id, user_id)
    run.status = new_status
    if new_status in [AgentRunStatus.COMPLETED, AgentRunStatus.STOPPED, AgentRunStatus.FAILED]:
        run.finished_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(run)
    return run


def get_dashboard_kpis(db: Session, user_id: uuid.UUID) -> DashboardKPIResponse:
    """Compute real-time, per-user KPI overview metrics for the SaaS candidate dashboard."""
    pref = get_or_create_preferences(db, user_id)

    total_jobs = (
        db.query(Job)
        .join(JobSource, JobSource.id == Job.source_id)
        .filter(Job.is_active == True, JobSource.code != "mock_portal")
        .count()
    )
    total_matches = (
        db.query(JobMatch)
        .filter(JobMatch.user_profile_id == user_id, JobMatch.eligibility_passed == True)
        .count()
    )
    strong_matches = (
        db.query(JobMatch)
        .filter(
            JobMatch.user_profile_id == user_id,
            JobMatch.eligibility_passed == True,
            JobMatch.overall_score >= 80.0,
        )
        .count()
    )
    total_applications = db.query(Application).filter(Application.user_profile_id == user_id).count()
    applied_confirmed = (
        db.query(Application)
        .filter(Application.user_profile_id == user_id, Application.status == ApplicationStatus.APPLIED_CONFIRMED)
        .count()
    )
    needs_action = (
        db.query(Application)
        .filter(
            Application.user_profile_id == user_id,
            Application.status.in_([ApplicationStatus.NEEDS_USER_INPUT, ApplicationStatus.MANUAL_ACTION_REQUIRED]),
        )
        .count()
    )

    now = datetime.now(timezone.utc)
    start_of_day = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    daily_used = (
        db.query(Application)
        .filter(
            Application.user_profile_id == user_id,
            Application.status == ApplicationStatus.APPLIED_CONFIRMED,
            Application.submitted_at >= start_of_day,
        )
        .count()
    )

    return DashboardKPIResponse(
        total_jobs=total_jobs,
        total_matches=total_matches,
        strong_matches=strong_matches,
        total_applications=total_applications,
        applied_confirmed=applied_confirmed,
        needs_action=needs_action,
        auto_apply_enabled=pref.auto_apply_enabled,
        daily_application_limit=pref.daily_application_limit,
        daily_applications_used=daily_used,
    )
