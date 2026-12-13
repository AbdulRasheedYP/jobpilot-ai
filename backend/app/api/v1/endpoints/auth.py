from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    UserOut,
    ChangePasswordRequest,
    MessageResponse,
)
from backend.app.api.deps import get_current_user
from backend.app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
):
    """Register a new isolated SaaS candidate account and issue a JWT token."""
    return auth_service.register_user(db=db, payload=payload)


@router.post("/login", response_model=TokenResponse)
def login(
    login_data: LoginRequest,
    db: Session = Depends(get_db),
):
    """Authenticate a candidate account by email/password and issue a signed JWT."""
    return auth_service.authenticate_user(db=db, login_data=login_data)


@router.get("/me", response_model=UserOut)
def get_current_user_profile(
    current_user: UserProfile = Depends(get_current_user),
):
    """Get the currently authenticated user's account info."""
    return current_user


@router.post("/change-password", response_model=MessageResponse)
def update_password(
    payload: ChangePasswordRequest,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update password for the signed-in user after verifying current password."""
    return auth_service.change_password(db=db, user=current_user, payload=payload)
