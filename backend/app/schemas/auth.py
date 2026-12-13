import re
import uuid
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator, model_validator

DISPOSABLE_EMAIL_DOMAINS = {
    "mailinator.com",
    "tempmail.com",
    "temp-mail.org",
    "10minutemail.com",
    "guerrillamail.com",
    "yopmail.com",
    "trashmail.com",
    "fakeinbox.com",
    "throwawaymail.com",
    "getnada.com",
    "sharklasers.com",
    "dispostable.com",
    "maildrop.cc",
}

COMMON_DOMAIN_TYPOS = {
    "gmial.com": "gmail.com",
    "gmal.com": "gmail.com",
    "gamil.com": "gmail.com",
    "gnail.com": "gmail.com",
    "gmail.co": "gmail.com",
    "gmail.con": "gmail.com",
    "gmail.cm": "gmail.com",
    "yaho.com": "yahoo.com",
    "yahooo.com": "yahoo.com",
    "yahho.com": "yahoo.com",
    "hotmal.com": "hotmail.com",
    "outlok.com": "outlook.com",
}


def validate_strict_email(email: EmailStr) -> str:
    """Normalize email and enforce strict domain/Gmail syntax and anti-disposable checks."""
    cleaned = str(email).strip().lower()
    if "@" not in cleaned:
        raise ValueError("Please enter a valid email address.")
    local, domain = cleaned.rsplit("@", 1)

    if domain in COMMON_DOMAIN_TYPOS:
        suggested = COMMON_DOMAIN_TYPOS[domain]
        raise ValueError(f"Invalid email domain '{domain}'. Did you mean @{suggested}?")

    if domain in DISPOSABLE_EMAIL_DOMAINS:
        raise ValueError("Disposable or temporary email addresses are not allowed.")

    if domain in {"gmail.com", "googlemail.com"}:
        base_local = local.split("+", 1)[0]
        if not base_local or len(base_local) > 30:
            raise ValueError("Please enter a valid Gmail address.")
        if base_local.startswith(".") or base_local.endswith(".") or ".." in base_local:
            raise ValueError("Invalid Gmail address format (check dots in username).")
        if not re.fullmatch(r"[a-z0-9.]+", base_local):
            raise ValueError("Gmail usernames may only contain letters, numbers, and dots.")

    return cleaned


def validate_strong_password(password: str) -> str:
    """Enforce production-grade password complexity on registration and resets."""
    if not password or len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if len(password) > 128:
        raise ValueError("Password must not exceed 128 characters.")
    if any(ch.isspace() for ch in password):
        raise ValueError("Password must not contain spaces.")
    if not re.search(r"[A-Z]", password):
        raise ValueError("Password must include at least one uppercase letter.")
    if not re.search(r"[a-z]", password):
        raise ValueError("Password must include at least one lowercase letter.")
    if not re.search(r"[0-9]", password):
        raise ValueError("Password must include at least one number.")
    return password


def normalize_full_name(name: str) -> str:
    cleaned = re.sub(r"\s+", " ", (name or "").strip())
    if len(cleaned) < 2:
        raise ValueError("Full name must be at least 2 characters long.")
    return cleaned


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, v: str) -> str:
        return normalize_full_name(v)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return validate_strict_email(v)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def verify_passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()


class TokenResponse(BaseModel):
    access_token: Optional[str] = None
    token_type: str = "bearer"
    expires_in: int = 0
    email: Optional[str] = None
    email_verified: bool = False
    auth_provider: str = "email"
    verification_otp_sent: bool = False
    requires_verification: bool = False
    message: Optional[str] = None


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    email_verified: bool = False
    auth_provider: str = "email"

    model_config = ConfigDict(from_attributes=True)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def verify_passwords_match(self):
        if self.new_password != self.confirm_password:
            raise ValueError("New password and confirmation do not match.")
        return self


class OTPPurposeRequest(BaseModel):
    email: EmailStr
    purpose: Literal["verify_email", "password_reset"] = "verify_email"

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()


class VerifyEmailOTPRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, v: str) -> str:
        code = (v or "").strip()
        if not re.fullmatch(r"\d{6}", code):
            raise ValueError("OTP must be a 6-digit numeric code.")
        return code


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()

    @field_validator("otp")
    @classmethod
    def validate_otp(cls, v: str) -> str:
        code = (v or "").strip()
        if not re.fullmatch(r"\d{6}", code):
            raise ValueError("OTP must be a 6-digit numeric code.")
        return code

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        return validate_strong_password(v)

    @model_validator(mode="after")
    def verify_passwords_match(self):
        if self.new_password != self.confirm_password:
            raise ValueError("New password and confirmation do not match.")
        return self


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=20, max_length=4096)


class AuthConfigResponse(BaseModel):
    google_enabled: bool
    google_client_id: Optional[str] = None
    email_otp_enabled: bool
    otp_resend_cooldown_seconds: int


class MessageResponse(BaseModel):
    message: str
    cooldown_seconds: Optional[int] = None
