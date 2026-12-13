import uuid
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from backend.app.api.deps import get_db, get_current_user
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.job import (
    JobResponse,
    JobListResponse,
    JobSyncRequest,
    JobSyncResponse,
    JobBookmarkResponse,
)
from backend.app.services import job_service

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.get("", response_model=JobListResponse)
def get_jobs(
    page: int = Query(1, ge=1, description="Page number"),
    size: int = Query(20, ge=1, le=100, description="Items per page"),
    is_remote: Optional[bool] = Query(None, description="Filter for remote jobs"),
    role: Optional[str] = Query(None, description="Filter by title role"),
    query: Optional[str] = Query(None, description="Text search across title, company, description"),
    location: Optional[str] = Query(None, description="Filter by location keyword"),
    min_score: Optional[float] = Query(None, description="Filter by minimum overall match score"),
    posted_within_days: Optional[int] = Query(None, description="Filter by job posting freshness in days"),
    source_id: Optional[uuid.UUID] = Query(None, description="Filter by job source"),
    validated_only: bool = Query(False, description="Only return jobs passing all 3 validation steps and score threshold"),
    saved_only: bool = Query(False, description="Only return jobs bookmarked by the candidate"),
    sort_by: str = Query("match_score", description="Sort order: 'match_score' or 'created_at'"),
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve discovered and normalized job listings ranked by matching score order."""
    items, total, pages = job_service.list_jobs(
        db=db,
        user=current_user,
        page=page,
        size=size,
        is_remote=is_remote,
        role=role,
        query=query,
        source_id=source_id,
        location=location,
        min_score=min_score,
        posted_within_days=posted_within_days,
        validated_only=validated_only,
        saved_only=saved_only,
        sort_by=sort_by,
    )
    unlocked_limit = None
    locked_count = 0
    if validated_only:
        from backend.app.services.billing_service import get_plan_limits
        unlocked_limit = get_plan_limits(current_user)["jobs_per_run_limit"]
        locked_count = max(0, total - unlocked_limit)
    return JobListResponse(
        items=items,
        total=total,
        page=page,
        size=size,
        pages=pages,
        unlocked_limit=unlocked_limit,
        locked_count=locked_count,
    )


@router.get("/{job_id}", response_model=JobResponse)
def get_job(
    job_id: uuid.UUID,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve full details of a specific job listing with candidate match score."""
    return job_service.get_job_by_id(db=db, job_id=job_id, user=current_user)


@router.post("/sync", response_model=JobSyncResponse)
async def sync_jobs(
    payload: JobSyncRequest,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Trigger manual job discovery synchronization from a permitted source.
    Defaults to 'mock_portal' or 'arbeitnow'.
    """
    source_code = payload.source_code or "arbeitnow"
    source = job_service.get_job_source_by_code(db=db, code=source_code)
    
    return await job_service.ingest_jobs_from_source(
        db=db,
        source=source,
        search_query=payload.query or "Python",
        location=payload.location,
    )


@router.post("/{job_id}/bookmark", response_model=JobBookmarkResponse)
def toggle_bookmark(
    job_id: uuid.UUID,
    saved: Optional[bool] = Query(None, description="Explicit bookmark state or omit to toggle"),
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Save or toggle a job bookmark for the current candidate."""
    is_saved = job_service.set_job_bookmark(db=db, user=current_user, job_id=job_id, saved=saved)
    return JobBookmarkResponse(job_id=job_id, is_saved=is_saved)


@router.delete("/{job_id}/bookmark", response_model=JobBookmarkResponse)
def remove_bookmark(
    job_id: uuid.UUID,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a saved job bookmark for the current candidate."""
    is_saved = job_service.set_job_bookmark(db=db, user=current_user, job_id=job_id, saved=False)
    return JobBookmarkResponse(job_id=job_id, is_saved=is_saved)
