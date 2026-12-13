from sqlalchemy import func
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
import uuid
from backend.app.core.config import settings
from backend.app.core.security import get_password_hash, verify_password, create_access_token
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    ChangePasswordRequest,
)


def register_user(db: Session, payload: RegisterRequest) -> TokenResponse:
    """Create an isolated SaaS candidate account with API-aligned default preferences."""
    clean_email = payload.email.strip().lower()
    existing = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error": {"code": "EMAIL_EXISTS", "message": "An account with this email already exists."}},
        )

    user = UserProfile(
        id=uuid.uuid4(),
        full_name=payload.full_name.strip(),
        email=clean_email,
        hashed_password=get_password_hash(payload.password),
        skills=[],
        education=[],
        experience=[],
        preferred_locations=[],
        languages=[],
        work_authorization={},
        sponsorship_required=False,
    )
    db.add(user)
    db.flush()

    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        target_roles=[],
        target_countries=[],
        work_modes=["remote", "onsite"],
        experience_levels=["fresher", "junior"],
        currency="INR",
        min_match_score=65,
        posted_within_days=7,
        auto_apply_enabled=False,
        daily_application_limit=10,
        weekly_application_limit=50,
        excluded_companies=[],
    )
    db.add(pref)
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(subject=user.id),
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def change_password(
    db: Session,
    user: UserProfile,
    payload: ChangePasswordRequest,
) -> dict:
    """Verify current credentials and update hashed password for authenticated user."""
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from current password.",
        )

    user.hashed_password = get_password_hash(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}


def authenticate_user(db: Session, login_data: LoginRequest) -> TokenResponse:
    """Verify candidate credentials and issue a signed HS256 JWT token."""
    clean_email = login_data.email.strip().lower()
    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()

    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "UNAUTHORIZED", "message": "Incorrect email or password"}},
        )

    return TokenResponse(
        access_token=create_access_token(subject=user.id),
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def change_password(
    db: Session,
    user: UserProfile,
    payload: ChangePasswordRequest,
) -> dict:
    """Verify current credentials and update hashed password for authenticated user."""
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from current password.",
        )

    user.hashed_password = get_password_hash(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}
