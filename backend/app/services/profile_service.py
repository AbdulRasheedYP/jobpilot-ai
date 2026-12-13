import uuid
import logging
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.profile import ProfileUpdate

logger = logging.getLogger(__name__)


def get_profile(db: Session, user_id: uuid.UUID) -> UserProfile:
    user = db.query(UserProfile).filter(UserProfile.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User profile not found")
    return user


def update_profile(db: Session, user: UserProfile, update_data: ProfileUpdate) -> UserProfile:
    update_dict = update_data.model_dump(exclude_unset=True)

    # Strict email collision and re-verification enforcement
    if "email" in update_dict and update_dict["email"]:
        new_email = str(update_dict["email"]).strip().lower()
        existing = (
            db.query(UserProfile)
            .filter(func.lower(UserProfile.email) == new_email, UserProfile.id != user.id)
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email address is already registered to another account.",
            )
        if new_email != (user.email or "").strip().lower():
            update_dict["email_verified"] = False
        update_dict["email"] = new_email

    for key, value in update_dict.items():
        if hasattr(user, key):
            setattr(user, key, value)

    db.commit()
    db.refresh(user)

    # Dynamically expand database lookup taxonomy with user-confirmed skills
    if "skills" in update_dict and update_dict["skills"]:
        try:
            from backend.app.services.lookup_service import add_lookup_if_missing
            for skill in update_dict["skills"]:
                if isinstance(skill, str) and skill.strip():
                    add_lookup_if_missing(db, "skill", skill.strip())
        except Exception as e:
            logger.warning("Failed to auto-register skill lookup: %s", e)

    return user
