import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.core.security import get_password_hash, verify_password, create_access_token
from backend.app.core.config import settings
from backend.app.models.user_profile import UserProfile, JobPreference
from backend.app.schemas.auth import RegisterRequest, LoginRequest, TokenResponse, UserOut
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
):
    """Register a new isolated SaaS candidate account and issue a JWT token."""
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

    access_token = create_access_token(subject=user.id)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/login", response_model=TokenResponse)
def login(
    login_data: LoginRequest,
    db: Session = Depends(get_db)
):
    """Authenticate a candidate account strictly by email/password and issue a signed JWT."""
    clean_email = login_data.email.strip().lower()
    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()

    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "UNAUTHORIZED", "message": "Incorrect email or password"}},
        )

    access_token = create_access_token(subject=user.id)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.get("/me", response_model=UserOut)
def get_current_user_profile(
    current_user: UserProfile = Depends(get_current_user)
):
    """Get the currently authenticated user's account info."""
    return current_user
