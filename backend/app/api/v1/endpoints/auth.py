from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.auth import (
    AuthConfigResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    GoogleLoginRequest,
    LoginRequest,
    MessageResponse,
    OTPPurposeRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserOut,
    VerifyEmailOTPRequest,
)
from backend.app.api.deps import get_current_user
from backend.app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "local"


@router.get("/config", response_model=AuthConfigResponse)
def get_auth_configuration():
    """Return non-sensitive auth capabilities (Google OAuth & Email OTP status)."""
    return auth_service.get_auth_config()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Register a new isolated SaaS candidate account and issue a JWT token."""
    return auth_service.register_user(db=db, payload=payload, client_ip=_client_ip(request))


@router.post("/login", response_model=TokenResponse)
def login(
    login_data: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Authenticate a candidate account by email/password and issue a signed JWT."""
    return auth_service.authenticate_user(db=db, login_data=login_data, client_ip=_client_ip(request))


@router.post("/google", response_model=TokenResponse)
def google_login(
    payload: GoogleLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Authenticate or register via a verified Google ID token."""
    return auth_service.authenticate_google_user(db=db, payload=payload, client_ip=_client_ip(request))


@router.post("/send-otp", response_model=MessageResponse)
@router.post("/resend-otp", response_model=MessageResponse)
def send_or_resend_otp(
    payload: OTPPurposeRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Send or resend a 6-digit email OTP with server-enforced resend cooldown."""
    return auth_service.send_or_resend_otp(db=db, payload=payload, client_ip=_client_ip(request))


@router.post("/verify-email", response_model=TokenResponse)
def verify_email(
    payload: VerifyEmailOTPRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Verify the user's email ownership using their active 6-digit OTP and issue a JWT."""
    return auth_service.verify_email_otp(db=db, payload=payload, client_ip=_client_ip(request))


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Initiate a password reset flow by emailing a real 6-digit OTP."""
    return auth_service.forgot_password(db=db, payload=payload, client_ip=_client_ip(request))


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Reset candidate password after verifying active 6-digit reset OTP."""
    return auth_service.reset_password(db=db, payload=payload, client_ip=_client_ip(request))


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


@router.post("/logout", response_model=MessageResponse)
def logout(
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Invalidate active JWT sessions for the signed-in user."""
    return auth_service.logout_user(db=db, user=current_user)
