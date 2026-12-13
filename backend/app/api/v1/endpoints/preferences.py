from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.api.deps import get_db, get_current_user
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.preference import JobPreferenceResponse, JobPreferenceUpdate
from backend.app.services import preference_service

router = APIRouter(prefix="/preferences", tags=["Preferences"])


@router.get("", response_model=JobPreferenceResponse)
def get_preferences(
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve search parameters, scoring criteria, and application limits for the candidate."""
    return preference_service.get_or_create_preferences(db=db, user_id=current_user.id)


@router.put("", response_model=JobPreferenceResponse)
def update_preferences(
    payload: JobPreferenceUpdate,
    strict: bool = Query(False, description="Require non-empty search criteria (roles, locations, work modes, levels)"),
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update job search preferences and auto-apply parameters."""
    if strict:
        field_errors = {}
        if not (payload.target_roles and any(r.strip() for r in payload.target_roles)):
            field_errors["target_roles"] = "Please add at least one Target Role."
        if not (payload.work_modes and len(payload.work_modes) > 0):
            field_errors["work_modes"] = "Please select a Work Mode."
        if not (payload.experience_levels and len(payload.experience_levels) > 0):
            field_errors["experience_levels"] = "Please select at least one Experience Level."
        if not (payload.target_countries and any(c.strip() for c in payload.target_countries)):
            field_errors["target_countries"] = "Please add at least one Target Location."
        if payload.posted_within_days not in {1, 3, 7, 30}:
            field_errors["posted_within_days"] = "Date posted filter must be 1, 3, 7, or 30 days."
        if field_errors:
            first_msg = next(iter(field_errors.values()))
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={"message": first_msg, "fields": field_errors},
            )

    return preference_service.update_preferences(
        db=db,
        user_id=current_user.id,
        update_data=payload,
    )
