import uuid
import math
import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import desc
from fastapi import HTTPException, status
from backend.app.core.config import settings
from backend.app.models.agent_event import AgentRun, AgentEvent
from backend.app.models.enums import AgentRunStatus, ApplicationStatus
from backend.app.models.job import Job, JobSource
from backend.app.models.job_match import JobMatch
from backend.app.models.application import Application
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.schemas.agent import DashboardKPIResponse
from backend.app.services.preference_service import get_or_create_preferences
from backend.app.services.job_service import discover_and_ingest_concurrent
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
    Build dynamic, domain-agnostic search queries from the user's own target roles,
    verified CV skills, and experience levels (no hardcoded domain wordlists).
    """
    import re

    clean_roles: List[str] = []
    for raw_r in (target_roles or []):
        if not raw_r or not raw_r.strip():
            continue
        stripped = " ".join(re.sub(r"\([^)]*\)", "", raw_r).split())
        if stripped:
            clean_roles.append(stripped)

    clean_skills: List[str] = []
    for raw_s in (cv_skills or []):
        if not isinstance(raw_s, str):
            continue
        s = raw_s.strip()
        if len(s) < 2:
            continue
        # Prefer concise single technical token prefixes (e.g. "UiPath Studio" -> "UiPath")
        first_tok = s.split()[0] if len(s.split()) > 1 else s
        if len(first_tok) >= 2 and first_tok not in clean_skills:
            clean_skills.append(first_tok)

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

    # 1. Always search core clean role names across user's primary roles first
    for role in clean_roles[:2]:
        _add_query(role)

    # 2. For entry-level candidates (Fresher/Junior), place an explicit entry query inside top 3 slots
    entry_prefix = "Fresher" if levels == {"fresher"} else "Junior"

    for role in clean_roles[:2]:
        role_lower = role.lower()
        role_tokens = set(role_lower.replace("/", " ").split())
        has_seniority = bool(role_tokens & SENIORITY_WORDS)

        follow_skill = next((s for s in clean_skills if s.lower() not in role_lower), None)
        if entry_only and not has_seniority:
            if follow_skill:
                _add_query(f"{entry_prefix} {role} {follow_skill}")
                _add_query(f"{role} {follow_skill}")
            else:
                _add_query(f"{entry_prefix} {role}")
        elif follow_skill:
            _add_query(f"{role} {follow_skill}")

    for role in clean_roles[2:3]:
        _add_query(role)

    return queries[:max_queries]


def _is_source_configured(src: JobSource) -> bool:
    """Check whether a metered/API-key source actually has credentials configured."""
    cfg = src.config or {}
    if src.code == "jsearch":
        return bool(cfg.get("api_key") or settings.JSEARCH_RAPIDAPI_KEY)
    if src.code == "serpapi":
        return bool(cfg.get("api_key") or settings.SERPAPI_API_KEY)
    if src.code == "adzuna":
        return bool((cfg.get("app_id") or settings.ADZUNA_APP_ID) and (cfg.get("app_key") or settings.ADZUNA_APP_KEY))
    return True


def plan_discovery_execution(
    user: UserProfile,
    pref: JobPreference,
    sources: List[JobSource],
    clean_roles: List[str],
    clean_locations: List[str],
    allowed_modes: List[str],
    max_qualified_limit: int = 25,
) -> Dict[str, Any]:
    """
    Build a budgeted, wave-tiered Agent Execution Plan:
      - Wave 1 (Precision Paid/Keyed APIs: jsearch, serpapi, adzuna): max 2 queries x 2 locations
      - Wave 2 (Free Public Feeds: remotive, remoteok, arbeitnow): max 2 queries x 1 location (skipped if Wave 1 hits limit)
      - Wave 3 (Fallback Aggregator: live_aggregator): max 1 query x 1 location (only if Waves 1+2 still need jobs)
    Prevents API quota burn (e.g. 126 calls/click) and caps saved DB results at Top `max_qualified_limit`.
    """
    queries = build_targeted_api_queries(
        target_roles=clean_roles,
        cv_skills=user.skills or [],
        experience_levels=pref.experience_levels or [],
        max_queries=4,
    )
    locations = clean_locations[:3] if clean_locations else [None]
    remote_only = allowed_modes == ["remote"]
    onsite_only = "remote" not in allowed_modes

    eligible_sources = [
        s for s in sorted(sources, key=lambda s: SOURCE_PRIORITY.get(s.code, 99))
        if _is_source_configured(s) and not (onsite_only and s.code in ("remotive", "remoteok"))
    ]

    wave1_tasks: List[Tuple[JobSource, str, Optional[str]]] = []
    wave2_tasks: List[Tuple[JobSource, str, Optional[str]]] = []
    wave3_tasks: List[Tuple[JobSource, str, Optional[str]]] = []

    top_queries = queries[:3]
    primary_loc = locations[0] if locations else None

    for src in eligible_sources:
        if src.code in ("jsearch", "serpapi", "adzuna"):
            for term in top_queries:
                for loc in locations:
                    wave1_tasks.append((src, term, loc))
        elif src.code in ("remotive", "remoteok"):
            # Remote feeds are location-agnostic endpoints: 1 call per top query avoids duplicate work
            for term in top_queries:
                wave2_tasks.append((src, term, primary_loc if remote_only else None))
        elif src.code == "arbeitnow":
            for term in top_queries:
                wave2_tasks.append((src, term, primary_loc))
        else:
            for term in top_queries[:2]:
                wave3_tasks.append((src, term, primary_loc))

    planned_waves = [w for w in (wave1_tasks, wave2_tasks, wave3_tasks) if w]
    total_planned_calls = sum(len(w) for w in planned_waves)

    return {
        "queries": top_queries,
        "locations": locations,
        "sources": eligible_sources,
        "source_codes": [s.code for s in eligible_sources],
        "planned_waves": planned_waves,
        "max_api_calls": total_planned_calls,
        "max_qualified_limit": max_qualified_limit,
        "cv_skills_used": list((user.skills or [])[:3]),
        "experience_levels": list(pref.experience_levels or []),
        "remote_only": remote_only,
        "onsite_only": onsite_only,
        "posted_within_days": getattr(pref, "posted_within_days", None),
        "min_match_score": pref.min_match_score,
    }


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
    """Mark an agent run FAILED cleanly, rolling back any failed transaction first."""
    run_id = getattr(run, "id", None)
    try:
        db.rollback()
    except Exception:
        pass
    try:
        target = db.query(AgentRun).filter(AgentRun.id == run_id).first() if run_id else run
        if target:
            target.status = AgentRunStatus.FAILED
            target.error_summary = (message or "Agent run failed")[:1000]
            target.finished_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(target)
            log_event(db, target.id, stage, "RUN_FAILED", (message or "Agent run failed")[:1000])
    except Exception as fail_err:
        logger.error("Failed persisting FAILED status for run %s: %s", run_id, fail_err)


async def _run_discovery_stage(
    db: Session,
    run: AgentRun,
    user: UserProfile,
    pref: JobPreference,
    clean_roles: List[str],
    clean_locations: List[str],
    allowed_modes: List[str],
    cycle_limit: int,
) -> Tuple[List[uuid.UUID], Dict[str, int]]:
    """Stage 1 & 2: Plan candidate-driven queries, fetch APIs concurrently, and pre-validate in memory."""
    all_sources = (
        db.query(JobSource)
        .filter(JobSource.is_enabled == True, JobSource.code != "mock_portal")
        .all()
    )
    plan = plan_discovery_execution(
        user=user,
        pref=pref,
        sources=all_sources,
        clean_roles=clean_roles,
        clean_locations=clean_locations,
        allowed_modes=allowed_modes,
        max_qualified_limit=cycle_limit,
    )

    skills_preview = ", ".join(plan["cv_skills_used"]) or "none listed"
    levels_preview = ", ".join(plan["experience_levels"]) or "any"
    modes_preview = ", ".join(allowed_modes) or "any"
    freshness_label = f"{plan['posted_within_days']}d" if plan.get("posted_within_days") else "any"
    log_event(
        db,
        run.id,
        "PLANNING",
        "PLAN_CREATED",
        (
            f"Budgeted plan: max {plan['max_api_calls']} API calls across {len(plan['planned_waves'])} waves "
            f"(limit: top {plan['max_qualified_limit']} jobs, loc: [{', '.join(plan['locations'])}], "
            f"mode: [{modes_preview}], level: [{levels_preview}], posted <= {freshness_label}, "
            f"skills: [{skills_preview}], score >= {plan['min_match_score']}%)."
        ),
        {
            "queries": plan["queries"],
            "locations": plan["locations"],
            "work_modes": allowed_modes,
            "posted_within_days": plan.get("posted_within_days"),
            "min_match_score": plan["min_match_score"],
            "sources": plan["source_codes"],
            "max_api_calls": plan["max_api_calls"],
            "max_qualified_limit": plan["max_qualified_limit"],
            "experience_levels": plan["experience_levels"],
        },
    )

    log_event(
        db,
        run.id,
        "DISCOVERY",
        "DISCOVERY_STARTED",
        f"Executing Wave-tiered API fetch ({', '.join(plan['queries'][:2])}) with early-stop cap ({plan['max_qualified_limit']})...",
    )

    def _on_funnel_update(snapshot: Dict[str, Any]) -> None:
        src_name = str(snapshot.get("source") or "feed").upper()
        loc_text = f" ({snapshot['location']})" if snapshot.get("location") else ""
        log_event(
            db,
            run.id,
            "DISCOVERY",
            "SOURCE_FETCHED",
            (
                f"{src_name} [{snapshot.get('completed_calls', 0)}/{snapshot.get('total_calls', 0)}]: "
                f"\"{snapshot.get('query', '')}\"{loc_text} -> +{snapshot.get('batch_fetched', 0)} raw "
                f"(Total scanned: {snapshot.get('total_fetched', 0)}, passed rules: {snapshot.get('qualified_so_far', 0)})."
            ),
            snapshot,
        )

    def _on_wave_progress(wave_idx: int, total_waves: int, wave_fetched: int, qualified_total: int) -> None:
        stage = "VALIDATION" if wave_fetched > 0 else "DISCOVERY"
        log_event(
            db,
            run.id,
            stage,
            "WAVE_PROGRESS",
            f"Wave {wave_idx}/{total_waves} fetched {wave_fetched} listings -> {qualified_total} passed pre-DB gates so far.",
            {
                "wave": wave_idx,
                "total_waves": total_waves,
                "wave_fetched": wave_fetched,
                "qualified_so_far": qualified_total,
            },
        )

    import inspect
    rejection_breakdown: Dict[str, int] = {}
    sig_params = inspect.signature(discover_and_ingest_concurrent).parameters
    discover_kwargs: Dict[str, Any] = {
        "db": db,
        "sources": plan["sources"],
        "search_terms": plan["queries"],
        "locations": plan["locations"],
        "posted_within_days": plan["posted_within_days"],
        "remote_only": plan["remote_only"],
        "onsite_only": plan["onsite_only"],
        "experience_levels": plan["experience_levels"],
        "user": user,
        "pref": pref,
        "planned_waves": plan["planned_waves"],
        "max_qualified_limit": plan["max_qualified_limit"],
        "on_wave_progress": _on_wave_progress,
        "should_stop": lambda: _check_run_stopped_flag(db, run),
    }
    if "on_funnel_update" in sig_params:
        discover_kwargs["on_funnel_update"] = _on_funnel_update
    if "rejection_breakdown" in sig_params:
        discover_kwargs["rejection_breakdown"] = rejection_breakdown

    total_fetched, new_jobs, rejected_count, touched_job_ids = await discover_and_ingest_concurrent(
        **discover_kwargs
    )

    duplicates_skipped = int(rejection_breakdown.get("duplicate_or_seen", 0) or 0)
    trimmed_overflow = int(rejection_breakdown.get("trimmed_overflow", 0) or 0)
    rule_rejected = max(0, total_fetched - duplicates_skipped - len(touched_job_ids) - trimmed_overflow)
    breakdown_parts = [
        f"{k.replace('_', ' ')}: {v}"
        for k, v in rejection_breakdown.items()
        if v > 0 and k != "trimmed_overflow"
    ]
    breakdown_text = f" ({', '.join(breakdown_parts)})" if breakdown_parts else ""

    run.jobs_discovered = new_jobs
    db.commit()
    log_event(
        db,
        run.id,
        "VALIDATION",
        "PRE_DB_VALIDATION_COMPLETED",
        (
            f"Fetched {total_fetched} listings -> Validator filtered {rejected_count} mismatches{breakdown_text}, "
            f"stored {len(touched_job_ids)} qualified matches ({new_jobs} new)."
        ),
        {
            "total_fetched": total_fetched,
            "duplicates_skipped": duplicates_skipped,
            "rule_rejected": rule_rejected,
            "rejected_in_memory": rejected_count,
            "trimmed_overflow": trimmed_overflow,
            "rejection_breakdown": rejection_breakdown,
            "qualified_count": len(touched_job_ids),
            "new_jobs": new_jobs,
            "sources_used": plan["source_codes"],
        },
    )
    return touched_job_ids, rejection_breakdown


def _run_matching_stage(
    db: Session,
    run: AgentRun,
    user: UserProfile,
    cycle_limit: int,
    priority_job_ids: Optional[List[uuid.UUID]] = None,
    strict_priority_only: bool = False,
) -> None:
    """Stage 3: Persist 3-layer validation audit and CV scores for qualified jobs."""
    log_event(
        db,
        run.id,
        "MATCHING",
        "MATCHING_STARTED",
        "Finalizing 3-layer validation scorecards (Search Criteria -> Profile Fit -> CV Match Score)...",
    )
    evaluated, eligible, strong = batch_evaluate_jobs(
        db=db,
        user=user,
        limit=max(cycle_limit * 8, 250),
        force_reevaluate=True,
        priority_job_ids=priority_job_ids,
        strict_priority_only=strict_priority_only,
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


def _run_decision_stage(
    db: Session,
    run: AgentRun,
    user: UserProfile,
    pref: JobPreference,
    priority_job_ids: List[uuid.UUID],
    cycle_limit: int,
    rejection_breakdown: Dict[str, int],
) -> None:
    """Stage 4 (Decision Making): Rank qualified picks, classify priority tiers, and surface data-driven advice."""
    q = (
        db.query(JobMatch, Job)
        .join(Job, Job.id == JobMatch.job_id)
        .filter(
            JobMatch.user_profile_id == user.id,
            JobMatch.eligibility_passed == True,
        )
    )
    if priority_job_ids:
        q = q.filter(JobMatch.job_id.in_(priority_job_ids))

    ranked = q.order_by(JobMatch.overall_score.desc()).limit(cycle_limit).all()
    selected_count = len(ranked)
    priority_apply_count = sum(1 for m, _ in ranked if (m.overall_score or 0) >= 80.0)
    top_pick = None
    if ranked:
        top_m, top_j = ranked[0]
        top_pick = {
            "title": top_j.title,
            "company": top_j.company_name,
            "score": round(float(top_m.overall_score or 0), 1),
        }

    # Build deterministic recommendation from real validation telemetry
    recommendation = None
    if selected_count < 3 and rejection_breakdown:
        dominant_key, dominant_cnt = max(rejection_breakdown.items(), key=lambda kv: kv[1], default=(None, 0))
        if dominant_cnt > 0:
            if dominant_key == "below_min_score":
                recommendation = (
                    f"{dominant_cnt} valid jobs scored below your {pref.min_match_score}% minimum threshold. "
                    "Lower Minimum CV Match Score to 65% in Search Rules to unlock them."
                )
            elif dominant_key == "experience_mismatch":
                recommendation = (
                    f"{dominant_cnt} roles required more years of experience than your current level filter. "
                    "Enable Junior (0-2 yrs) in Search Rules if applicable."
                )
            elif dominant_key == "location_or_work_mode":
                recommendation = (
                    f"{dominant_cnt} roles were filtered out by your location or work-mode rules. "
                    "Enable Remote or broaden Search Locations if open to relocation."
                )
            elif dominant_key == "expired_date":
                recommendation = (
                    f"{dominant_cnt} listings were older than your {pref.posted_within_days}-day freshness window. "
                    "Widen Date Posted Window to 14 or 30 days for more results."
                )
            elif dominant_key == "duplicate_or_seen":
                recommendation = (
                    f"Skipped {dominant_cnt} duplicates you already matched in earlier runs."
                )

    if selected_count > 0:
        msg = (
            f"Decision: Selected Top {selected_count} unique matches ({priority_apply_count} high-priority >=80%). "
            f"Best fit: {top_pick['title']} @ {top_pick['company']} ({top_pick['score']}%)."
        )
        if recommendation:
            msg = f"{msg} Tip: {recommendation}"
    else:
        msg = recommendation or "Decision: 0 listings passed all strict validation gates for the current rules."

    log_event(
        db,
        run.id,
        "DECISION",
        "DECISION_MADE",
        msg,
        {
            "selected_count": selected_count,
            "priority_apply_count": priority_apply_count,
            "top_pick": top_pick,
            "recommendation": recommendation,
        },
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


_BACKGROUND_TASKS: set = set()


def _check_run_stopped_flag(db: Session, run: AgentRun) -> bool:
    """Refresh run row safely to check whether /stop has been requested."""
    try:
        db.expire(run)
        db.refresh(run)
    except Exception:
        return False
    return run.status == AgentRunStatus.STOPPED


def _is_run_stopped(db: Session, run: AgentRun) -> bool:
    """Check fresh DB status and record STOPPED event cleanly when halting."""
    if _check_run_stopped_flag(db, run):
        if not run.finished_at:
            run.finished_at = datetime.now(timezone.utc)
            db.commit()
        log_event(db, run.id, "STOPPED", "RUN_STOPPED", "Agent execution stopped by user.")
        return True
    return False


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

    from backend.app.services.billing_service import get_plan_limits
    plan_job_limit = get_plan_limits(user)["jobs_per_run_limit"]
    cycle_limit = min(int(limit), plan_job_limit) if limit else plan_job_limit
    priority_job_ids: List[uuid.UUID] = []
    rejection_breakdown: Dict[str, int] = {}
    discovery_executed = False
    try:
        if run_type in ["DISCOVERY", "FULL_CYCLE"]:
            if _is_run_stopped(db, run):
                return run
            discovery_executed = True
            priority_job_ids, rejection_breakdown = await _run_discovery_stage(
                db, run, user, pref, clean_roles, clean_locations, allowed_modes, cycle_limit
            )

        if run_type in ["MATCHING", "FULL_CYCLE"]:
            if _is_run_stopped(db, run):
                return run
            _run_matching_stage(
                db,
                run,
                user,
                cycle_limit,
                priority_job_ids=priority_job_ids,
                strict_priority_only=discovery_executed,
            )

        if run_type in ["MATCHING", "FULL_CYCLE"]:
            if _is_run_stopped(db, run):
                return run
            _run_decision_stage(
                db=db,
                run=run,
                user=user,
                pref=pref,
                priority_job_ids=priority_job_ids,
                cycle_limit=cycle_limit,
                rejection_breakdown=rejection_breakdown,
            )

        if run_type == "APPLY" or (run_type == "FULL_CYCLE" and pref.auto_apply_enabled):
            if _is_run_stopped(db, run):
                return run
            await _run_prepare_and_apply_stages(db, run, user, pref, cycle_limit)

        if _is_run_stopped(db, run):
            return run

        run.status = AgentRunStatus.COMPLETED
        run.finished_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(run)
        log_event(db, run.id, "COMPLETED", "RUN_FINISHED", "Agent execution cycle completed successfully.")
    except Exception as e:
        logger.error(f"Agent run failed: {e}")
        _fail_run(db, run, f"Agent run encountered error: {e}", stage="ERROR")

    return run


async def _execute_cycle_background(
    run_id: uuid.UUID,
    user_id: uuid.UUID,
    run_type: str,
    limit: int,
) -> None:
    """Run agent pipeline in a dedicated DB session so HTTP triggers never time out."""
    from backend.app.core.database import SessionLocal

    bg_db = SessionLocal()
    try:
        user = bg_db.query(UserProfile).filter(UserProfile.id == user_id).first()
        if not user:
            return
        await execute_agent_cycle(
            db=bg_db,
            run_id=run_id,
            user=user,
            run_type=run_type,
            limit=limit,
        )
    except Exception as exc:
        logger.error("Background agent execution error [run_id=%s]: %s", run_id, exc)
        try:
            bg_db.rollback()
            run = bg_db.query(AgentRun).filter(AgentRun.id == run_id).first()
            if run and run.status == AgentRunStatus.RUNNING:
                _fail_run(bg_db, run, f"Background execution error: {exc}", stage="ERROR")
        except Exception:
            pass
    finally:
        bg_db.close()


def start_validated_run_background(
    db: Session,
    user: UserProfile,
    run_type: str = "FULL_CYCLE",
    limit: int = 25,
) -> AgentRun:
    """Validate search criteria synchronously, enforce plan quota, create run, and execute asynchronously."""
    from backend.app.services.billing_service import check_and_consume_run_quota

    pref = get_or_create_preferences(db, user.id)
    validate_agent_search_criteria(pref)
    check_and_consume_run_quota(db, user)
    run = create_agent_run(db=db, user=user)
    task = asyncio.create_task(_execute_cycle_background(run.id, user.id, run_type, limit))
    _BACKGROUND_TASKS.add(task)
    task.add_done_callback(_BACKGROUND_TASKS.discard)
    return run


async def start_validated_run(
    db: Session,
    user: UserProfile,
    run_type: str = "FULL_CYCLE",
    limit: int = 25,
) -> AgentRun:
    """Validate search criteria and plan quota up front before persisting and running a cycle."""
    from backend.app.services.billing_service import check_and_consume_run_quota

    pref = get_or_create_preferences(db, user.id)
    validate_agent_search_criteria(pref)
    check_and_consume_run_quota(db, user)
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
