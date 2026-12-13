import re
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _dedupe_clean_strings(items: Optional[List[str]]) -> Optional[List[str]]:
    if items is None:
        return None
    seen = set()
    cleaned: List[str] = []
    for item in items:
        if not isinstance(item, str):
            continue
        val = re.sub(r"\s+", " ", item.strip())
        if val and val.lower() not in seen:
            seen.add(val.lower())
            cleaned.append(val)
    return cleaned


class EducationItem(BaseModel):
    institution: str = Field(..., min_length=1, max_length=255)
    degree: str = Field(..., min_length=1, max_length=255)
    field_of_study: Optional[str] = None
    graduation_year: Optional[int] = Field(None, ge=1950, le=2035)
    gpa: Optional[str] = None


class ExperienceItem(BaseModel):
    company: str = Field(..., min_length=1, max_length=255)
    title: str = Field(..., min_length=1, max_length=255)
    start_date: str
    end_date: Optional[str] = None
    is_current: bool = False
    description: Optional[str] = None
    highlights: List[str] = Field(default_factory=list)


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, max_length=150)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(None, max_length=50)
    current_location: Optional[str] = Field(None, max_length=255)
    preferred_locations: Optional[List[str]] = None
    education: Optional[List[Dict[str, Any]]] = None
    skills: Optional[List[str]] = None
    experience: Optional[List[Dict[str, Any]]] = None
    languages: Optional[List[str]] = None
    work_authorization: Optional[Dict[str, Any]] = None
    sponsorship_required: Optional[bool] = None
    notice_period_days: Optional[int] = Field(None, ge=0, le=365)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = re.sub(r"\s+", " ", v.strip())
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters long.")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: Optional[EmailStr]) -> Optional[str]:
        if v is None:
            return None
        return str(v).strip().lower()

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            return None
        digits_only = re.sub(r"\D", "", cleaned)
        if not re.fullmatch(r"[+\d][\d\s\-().]{5,24}", cleaned) or not (7 <= len(digits_only) <= 15):
            raise ValueError("Please enter a valid phone number (7 to 15 digits).")
        return cleaned

    @field_validator("current_location")
    @classmethod
    def clean_location(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = re.sub(r"\s+", " ", v.strip())
        return cleaned or None

    @field_validator("preferred_locations", "skills", "languages")
    @classmethod
    def clean_string_lists(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        return _dedupe_clean_strings(v)


class ProfileResponse(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    email_verified: bool = False
    auth_provider: str = "email"
    phone: Optional[str] = None
    current_location: Optional[str] = None
    preferred_locations: List[str] = Field(default_factory=list)
    education: List[Dict[str, Any]] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    experience: List[Dict[str, Any]] = Field(default_factory=list)
    languages: List[str] = Field(default_factory=list)
    work_authorization: Dict[str, Any] = Field(default_factory=dict)
    sponsorship_required: bool = False
    notice_period_days: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
