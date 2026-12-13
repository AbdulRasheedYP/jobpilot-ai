import hashlib
import hmac
import logging
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.rate_limit import auth_rate_limiter
from backend.app.core.security import create_access_token, get_password_hash, verify_password
from backend.app.models.auth_otp import EmailOTP
from backend.app.models.user_profile import JobPreference, UserProfile
from backend.app.schemas.auth import (
    AuthConfigResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    GoogleLoginRequest,
    LoginRequest,
    OTPPurposeRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailOTPRequest,
)
from backend.app.services.email_service import is_email_delivery_configured, send_otp_email

logger = logging.getLogger("jobpilot.auth")

GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _hash_otp(email: str, purpose: str, otp_code: str) -> str:
    msg = f"{email.lower()}:{purpose}:{otp_code}".encode("utf-8")
    key = (settings.SECRET_KEY or "jobpilot-otp-secret").encode("utf-8")
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def _create_default_preferences(db: Session, user_id: uuid.UUID) -> None:
    pref = JobPreference(
        id=uuid.uuid4(),
        user_profile_id=user_id,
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


def _issue_token_response(
    user: UserProfile,
    verification_otp_sent: bool = False,
    message: Optional[str] = None,
) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(
            subject=user.id,
            token_version=getattr(user, "token_version", 1) or 1,
        ),
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        email=user.email,
        email_verified=bool(getattr(user, "email_verified", False)),
        auth_provider=getattr(user, "auth_provider", "email") or "email",
        verification_otp_sent=verification_otp_sent,
        requires_verification=False,
        message=message,
    )


def _create_and_send_otp(
    db: Session,
    email: str,
    purpose: str,
    full_name: Optional[str] = None,
) -> int:
    """
    Create a hashed 6-digit OTP, enforce resend cooldown, invalidate older OTPs,
    and deliver it through Resend email service.
    """
    now = datetime.now(timezone.utc)
    cooldown = max(15, int(settings.OTP_RESEND_COOLDOWN_SECONDS))

    latest_otp = (
        db.query(EmailOTP)
        .filter(EmailOTP.email == email, EmailOTP.purpose == purpose)
        .order_by(EmailOTP.created_at.desc())
        .first()
    )
    if latest_otp is not None:
        elapsed = (now - _as_utc(latest_otp.created_at)).total_seconds()
        if elapsed < cooldown:
            remaining = max(1, int(cooldown - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "error": {
                        "code": "OTP_COOLDOWN",
                        "message": f"Please wait {remaining}s before requesting another OTP.",
                        "retry_after_seconds": remaining,
                    }
                },
                headers={"Retry-After": str(remaining)},
            )

    # Generate 6-digit CSPRNG code
    otp_code = f"{secrets.randbelow(1_000_000):06d}"

    # Deliver via real email first before retiring older OTPs (fail-closed if email API unavailable)
    send_otp_email(to_email=email, otp_code=otp_code, purpose=purpose, full_name=full_name)

    # Retire previous unused OTPs for this (email, purpose)
    db.query(EmailOTP).filter(
        EmailOTP.email == email,
        EmailOTP.purpose == purpose,
        EmailOTP.used.is_(False),
    ).update({"used": True}, synchronize_session=False)

    expires_at = now + timedelta(minutes=max(2, int(settings.OTP_EXPIRE_MINUTES)))
    otp_row = EmailOTP(
        id=uuid.uuid4(),
        email=email,
        purpose=purpose,
        code_hash=_hash_otp(email, purpose, otp_code),
        expires_at=expires_at,
        attempts=0,
        used=False,
        created_at=now,
    )
    db.add(otp_row)
    db.commit()
    return cooldown


def _consume_valid_otp(db: Session, email: str, purpose: str, otp_code: str) -> EmailOTP:
    now = datetime.now(timezone.utc)
    otp_row = (
        db.query(EmailOTP)
        .filter(
            EmailOTP.email == email,
            EmailOTP.purpose == purpose,
            EmailOTP.used.is_(False),
        )
        .order_by(EmailOTP.created_at.desc())
        .first()
    )
    if not otp_row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new code.",
        )

    if _as_utc(otp_row.expires_at) < now:
        otp_row.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This OTP has expired. Please request a new code.",
        )

    max_attempts = max(1, int(settings.OTP_MAX_ATTEMPTS))
    if otp_row.attempts >= max_attempts:
        otp_row.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Too many wrong OTP attempts. Please request a fresh code.",
        )

    expected_hash = _hash_otp(email, purpose, otp_code)
    if not hmac.compare_digest(otp_row.code_hash, expected_hash):
        otp_row.attempts += 1
        remaining = max_attempts - otp_row.attempts
        if remaining <= 0:
            otp_row.used = True
        db.commit()
        msg = (
            "Invalid OTP code. Maximum attempts reached; please request a new OTP."
            if remaining <= 0
            else f"Invalid OTP code. {remaining} attempt{'s' if remaining != 1 else ''} remaining."
        )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)

    otp_row.used = True
    return otp_row


def get_auth_config() -> AuthConfigResponse:
    google_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    return AuthConfigResponse(
        google_enabled=bool(google_id),
        google_client_id=google_id or None,
        email_otp_enabled=is_email_delivery_configured(),
        otp_resend_cooldown_seconds=max(15, int(settings.OTP_RESEND_COOLDOWN_SECONDS)),
    )


def register_user(db: Session, payload: RegisterRequest, client_ip: str = "local") -> TokenResponse:
    """Create an isolated SaaS candidate account with strong validation & optional email OTP dispatch."""
    clean_email = payload.email.strip().lower()
    auth_rate_limiter.check_and_record(
        bucket="register",
        identifier=client_ip,
        max_attempts=15,
        window_seconds=300,
        error_message="Too many signup attempts from this client.",
    )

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
        email_verified=False,
        auth_provider="email",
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
    _create_default_preferences(db, user.id)

    # When Email OTP delivery is configured, require OTP verification BEFORE granting a session token.
    if is_email_delivery_configured():
        try:
            _create_and_send_otp(
                db=db,
                email=clean_email,
                purpose="verify_email",
                full_name=user.full_name,
            )
        except HTTPException:
            db.rollback()
            raise
        except Exception as exc:
            db.rollback()
            logger.error("Verification OTP send failed during signup: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not deliver verification OTP to your email. Please try again.",
            )

        db.refresh(user)
        return TokenResponse(
            access_token=None,
            token_type="bearer",
            expires_in=0,
            email=user.email,
            email_verified=False,
            auth_provider="email",
            verification_otp_sent=True,
            requires_verification=True,
            message=f"6-digit verification OTP sent to {clean_email}. Please verify to continue.",
        )

    db.commit()
    db.refresh(user)
    return _issue_token_response(user, verification_otp_sent=False)


def authenticate_user(db: Session, login_data: LoginRequest, client_ip: str = "local") -> TokenResponse:
    """Verify candidate credentials with rate limiting and issue a signed HS256 JWT token."""
    clean_email = login_data.email.strip().lower()
    auth_rate_limiter.check_and_record(
        bucket="login",
        identifier=f"{client_ip}:{clean_email}",
        max_attempts=10,
        window_seconds=300,
        error_message="Too many login attempts.",
    )

    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "UNAUTHORIZED", "message": "Incorrect email or password"}},
        )

    if is_email_delivery_configured() and not user.email_verified:
        try:
            _create_and_send_otp(
                db=db,
                email=clean_email,
                purpose="verify_email",
                full_name=user.full_name,
            )
        except HTTPException as exc:
            # If OTP is simply in cooldown, still direct user to enter their existing OTP
            if exc.status_code != status.HTTP_429_TOO_MANY_REQUESTS:
                raise
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": {
                    "code": "EMAIL_NOT_VERIFIED",
                    "message": f"Email not verified yet. Enter the 6-digit OTP sent to {clean_email}.",
                },
                "email": clean_email,
            },
        )

    return _issue_token_response(user)


def send_or_resend_otp(
    db: Session,
    payload: OTPPurposeRequest,
    client_ip: str = "local",
) -> dict:
    clean_email = payload.email.strip().lower()
    auth_rate_limiter.check_and_record(
        bucket=f"otp_send:{payload.purpose}",
        identifier=f"{client_ip}:{clean_email}",
        max_attempts=6,
        window_seconds=600,
        error_message="Too many OTP requests.",
    )

    if not is_email_delivery_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Email OTP delivery is not configured on the server yet. "
                "Please configure RESEND_API_KEY in backend environment variables."
            ),
        )

    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()
    if not user:
        if payload.purpose == "password_reset":
            return {
                "message": "If an account exists for this email, a 6-digit password reset code has been sent.",
                "cooldown_seconds": int(settings.OTP_RESEND_COOLDOWN_SECONDS),
            }
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with this email address.",
        )

    if payload.purpose == "verify_email" and user.email_verified:
        return {"message": "This email address is already verified."}

    cooldown = _create_and_send_otp(
        db=db,
        email=clean_email,
        purpose=payload.purpose,
        full_name=user.full_name,
    )
    msg = (
        "If an account exists for this email, a 6-digit password reset code has been sent."
        if payload.purpose == "password_reset"
        else f"Verification OTP sent to {clean_email}."
    )
    return {"message": msg, "cooldown_seconds": cooldown}


def verify_email_otp(
    db: Session,
    payload: VerifyEmailOTPRequest,
    client_ip: str = "local",
) -> TokenResponse:
    clean_email = payload.email.strip().lower()
    auth_rate_limiter.check_and_record(
        bucket="verify_email",
        identifier=f"{client_ip}:{clean_email}",
        max_attempts=10,
        window_seconds=300,
        error_message="Too many OTP verification attempts.",
    )

    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    if user.email_verified:
        return _issue_token_response(user, message="Email address is already verified.")

    _consume_valid_otp(db=db, email=clean_email, purpose="verify_email", otp_code=payload.otp)
    user.email_verified = True
    db.commit()
    db.refresh(user)
    return _issue_token_response(user, message="Email verified successfully!")


def forgot_password(
    db: Session,
    payload: ForgotPasswordRequest,
    client_ip: str = "local",
) -> dict:
    return send_or_resend_otp(
        db=db,
        payload=OTPPurposeRequest(email=payload.email, purpose="password_reset"),
        client_ip=client_ip,
    )


def reset_password(
    db: Session,
    payload: ResetPasswordRequest,
    client_ip: str = "local",
) -> dict:
    clean_email = payload.email.strip().lower()
    auth_rate_limiter.check_and_record(
        bucket="reset_password",
        identifier=f"{client_ip}:{clean_email}",
        max_attempts=10,
        window_seconds=300,
        error_message="Too many password reset attempts.",
    )

    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP or email address.",
        )

    _consume_valid_otp(db=db, email=clean_email, purpose="password_reset", otp_code=payload.otp)

    if verify_password(payload.new_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from your previous password.",
        )

    user.hashed_password = get_password_hash(payload.new_password)
    user.email_verified = True
    user.token_version = (getattr(user, "token_version", 1) or 1) + 1
    db.commit()
    return {"message": "Password reset successfully. You can now sign in with your new password."}


def authenticate_google_user(
    db: Session,
    payload: GoogleLoginRequest,
    client_ip: str = "local",
) -> TokenResponse:
    """Verify Google Identity Services ID token via Google tokeninfo and sign in or create user."""
    auth_rate_limiter.check_and_record(
        bucket="google_login",
        identifier=client_ip,
        max_attempts=15,
        window_seconds=300,
        error_message="Too many Google authentication attempts.",
    )

    client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Sign-In is not configured on the server yet (missing GOOGLE_CLIENT_ID).",
        )

    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(GOOGLE_TOKENINFO_URL, params={"id_token": payload.id_token})
    except httpx.HTTPError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not verify Google token with Google servers.",
        )

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google Sign-In credential.",
        )

    claims = resp.json()
    if claims.get("aud") != client_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token audience mismatch.",
        )

    if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token issuer.",
        )

    if str(claims.get("email_verified", "")).lower() != "true":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your Google email must be verified before signing in.",
        )

    try:
        exp_ts = int(claims.get("exp", 0))
    except (TypeError, ValueError):
        exp_ts = 0
    if exp_ts and exp_ts < int(time.time()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Sign-In session expired. Please try again.",
        )

    clean_email = (claims.get("email") or "").strip().lower()
    if not clean_email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email missing.",
        )

    full_name = (claims.get("name") or clean_email.split("@")[0]).strip()[:150]
    user = db.query(UserProfile).filter(func.lower(UserProfile.email) == clean_email).first()

    if not user:
        user = UserProfile(
            id=uuid.uuid4(),
            full_name=full_name or "Candidate",
            email=clean_email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
            email_verified=True,
            auth_provider="google",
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
        _create_default_preferences(db, user.id)
        db.commit()
        db.refresh(user)
    else:
        changed = False
        if not user.email_verified:
            user.email_verified = True
            changed = True
        if not user.full_name and full_name:
            user.full_name = full_name
            changed = True
        if changed:
            db.commit()
            db.refresh(user)

    return _issue_token_response(user)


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
    user.token_version = (getattr(user, "token_version", 1) or 1) + 1
    db.commit()
    return {"message": "Password updated successfully."}


def logout_user(db: Session, user: UserProfile) -> dict:
    """Revoke all existing JWT sessions for this user by incrementing token_version."""
    user.token_version = (getattr(user, "token_version", 1) or 1) + 1
    db.commit()
    return {"message": "Signed out cleanly across active sessions."}
