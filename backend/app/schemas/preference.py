import re
import uuid
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ALLOWED_WORK_MODES = {"remote", "onsite", "hybrid"}
ALLOWED_EXPERIENCE_LEVELS = {"fresher", "junior", "mid", "senior"}


def _dedupe_clean_list(items: Optional[List[str]]) -> Optional[List[str]]:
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


class JobPreferenceBase(BaseModel):
    target_roles: List[str] = Field(default_factory=list)
    target_countries: List[str] = Field(default_factory=list)
    work_modes: List[str] = Field(default_factory=lambda: ["remote", "onsite"])
    experience_levels: List[str] = Field(default_factory=lambda: ["fresher", "junior"])
    min_salary: Optional[int] = None
    max_salary: Optional[int] = None
    currency: str = "INR"
    min_match_score: int = 70
    posted_within_days: Optional[int] = 7
    auto_apply_enabled: bool = False
    daily_application_limit: int = 10
    weekly_application_limit: int = 50
    excluded_companies: List[str] = Field(default_factory=list)


class JobPreferenceUpdate(BaseModel):
    target_roles: Optional[List[str]] = None
    target_countries: Optional[List[str]] = None
    work_modes: Optional[List[str]] = None
    experience_levels: Optional[List[str]] = None
    min_salary: Optional[int] = Field(None, ge=0)
    max_salary: Optional[int] = Field(None, ge=0)
    currency: Optional[str] = Field(None, min_length=3, max_length=10)
    min_match_score: Optional[int] = Field(None, ge=50, le=95)
    posted_within_days: Optional[int] = None
    auto_apply_enabled: Optional[bool] = None
    daily_application_limit: Optional[int] = Field(None, ge=1, le=100)
    weekly_application_limit: Optional[int] = Field(None, ge=1, le=500)
    excluded_companies: Optional[List[str]] = None

    @field_validator("target_roles")
    @classmethod
    def validate_target_roles(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        cleaned = _dedupe_clean_list(v) or []
        if len(cleaned) > 15:
            raise ValueError("You can target up to 15 roles at a time.")
        return cleaned

    @field_validator("target_countries")
    @classmethod
    def validate_target_countries(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        cleaned = _dedupe_clean_list(v) or []
        if len(cleaned) > 15:
            raise ValueError("You can select up to 15 locations at a time.")
        return cleaned

    @field_validator("excluded_companies")
    @classmethod
    def clean_excluded_companies(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        return _dedupe_clean_list(v)

    @field_validator("work_modes")
    @classmethod
    def validate_work_modes(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        cleaned = [m.strip().lower() for m in v if isinstance(m, str) and m.strip()]
        invalid = [m for m in cleaned if m not in ALLOWED_WORK_MODES]
        if invalid:
            raise ValueError(
                f"Unsupported work mode(s): {', '.join(invalid)}. Allowed: remote, onsite, hybrid."
            )
        deduped = list(dict.fromkeys(cleaned))
        if not deduped:
            raise ValueError("Please select at least one Work Mode (remote or onsite).")
        return deduped

    @field_validator("experience_levels")
    @classmethod
    def validate_experience_levels(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        cleaned = [lvl.strip().lower() for lvl in v if isinstance(lvl, str) and lvl.strip()]
        invalid = [lvl for lvl in cleaned if lvl not in ALLOWED_EXPERIENCE_LEVELS]
        if invalid:
            raise ValueError(
                f"Unsupported experience level(s): {', '.join(invalid)}. Allowed: fresher, junior, mid, senior."
            )
        deduped = list(dict.fromkeys(cleaned))
        if not deduped:
            raise ValueError("Please select at least one Experience Level.")
        return deduped

    @field_validator("posted_within_days")
    @classmethod
    def validate_posted_within_days(cls, v: Optional[int]) -> Optional[int]:
        if v is None:
            return None
        if not (1 <= v <= 90):
            raise ValueError("Date posted filter must be between 1 and 90 days.")
        return v

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().upper()
        if not re.fullmatch(r"[A-Z]{3}", cleaned):
            raise ValueError("Currency must be a 3-letter ISO code (e.g. INR, USD, EUR).")
        return cleaned

    @model_validator(mode="after")
    def validate_salary_range(self):
        if (
            self.min_salary is not None
            and self.max_salary is not None
            and self.max_salary < self.min_salary
        ):
            raise ValueError("Maximum salary must be greater than or equal to minimum salary.")
        return self


class JobPreferenceResponse(JobPreferenceBase):
    id: uuid.UUID
    user_profile_id: uuid.UUID
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
