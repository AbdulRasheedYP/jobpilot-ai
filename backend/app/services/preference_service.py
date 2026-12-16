import uuid
from sqlalchemy.orm import Session
from backend.app.models.user_profile import JobPreference
from backend.app.schemas.preference import JobPreferenceUpdate


def get_or_create_preferences(db: Session, user_id: uuid.UUID) -> JobPreference:
    pref = db.query(JobPreference).filter(JobPreference.user_profile_id == user_id).first()
    if not pref:
        pref = JobPreference(
            id=uuid.uuid4(),
            user_profile_id=user_id,
            target_roles=[],
            target_countries=[],
            work_modes=[],
            experience_levels=[],
            min_salary=None,
            max_salary=None,
            currency="INR",
            min_match_score=70,
            posted_within_days=None,
            auto_apply_enabled=False,
            daily_application_limit=5,
            weekly_application_limit=25,
            excluded_companies=[],
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


def update_preferences(
    db: Session,
    user_id: uuid.UUID,
    update_data: JobPreferenceUpdate,
) -> JobPreference:
    pref = get_or_create_preferences(db, user_id)
    update_dict = update_data.model_dump(exclude_unset=True)

    for key, value in update_dict.items():
        if hasattr(pref, key):
            setattr(pref, key, value)

    db.commit()
    db.refresh(pref)

    # Re-evaluate user's existing JobMatch records whenever search/eligibility rules change
    filter_keys = {
        "target_roles",
        "target_countries",
        "work_modes",
        "experience_levels",
        "posted_within_days",
        "min_match_score",
        "min_salary",
        "currency",
        "excluded_companies",
    }
    if filter_keys & set(update_dict.keys()):
        try:
            from backend.app.models.job_match import JobMatch
            from backend.app.models.user_profile import UserProfile
            from backend.app.services.matching_engine import evaluate_and_save_match

            existing_matches = (
                db.query(JobMatch)
                .filter(JobMatch.user_profile_id == user_id)
                .all()
            )
            if existing_matches:
                user = db.query(UserProfile).filter(UserProfile.id == user_id).first()
                if user:
                    for jm in existing_matches:
                        if jm.job:
                            evaluate_and_save_match(db=db, user=user, job=jm.job)
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning(f"Failed re-evaluating matches after preference update: {e}")

    # Dynamically expand database lookup taxonomy with user-confirmed roles and locations
    try:
        from backend.app.services.lookup_service import add_lookup_if_missing
        if "target_roles" in update_dict and update_dict["target_roles"]:
            for role in update_dict["target_roles"]:
                if isinstance(role, str) and role.strip():
                    add_lookup_if_missing(db, "role", role.strip())

        if "target_countries" in update_dict and update_dict["target_countries"]:
            for loc in update_dict["target_countries"]:
                if isinstance(loc, str) and loc.strip():
                    add_lookup_if_missing(db, "location", loc.strip())
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f"Failed to auto-register role/location lookup: {e}")

    return pref
