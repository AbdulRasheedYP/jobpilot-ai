import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict, Field


class JobSourceResponse(BaseModel):
    id: uuid.UUID
    name: str
    code: str
    is_enabled: bool
    permits_auto_apply: bool
    rate_limit_per_minute: int
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class JobSourceUpdate(BaseModel):
    is_enabled: Optional[bool] = None
    permits_auto_apply: Optional[bool] = None


class JobSourceCreate(BaseModel):
    name: str
    code: str
    adapter_class: str
    is_enabled: bool = True
    permits_auto_apply: bool = False
    rate_limit_per_minute: int = 30
    config: Dict[str, Any] = Field(default_factory=dict)


class JobResponse(BaseModel):
    id: uuid.UUID
    source_id: uuid.UUID
    source_name: Optional[str] = None
    external_id: str
    company_name: str
    title: str
    description: str
    location: str
    is_remote: bool
    employment_type: Optional[str] = None
    experience_level: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: Optional[str] = None
    skills_required: List[str] = Field(default_factory=list)
    application_url: str
    canonical_url: str
    posted_at: Optional[datetime] = None
    is_active: bool
    match_score: Optional[float] = None
    eligibility_passed: Optional[bool] = None
    decision_reasons: List[str] = Field(default_factory=list)
    matched_skills: List[str] = Field(default_factory=list)
    missing_skills: List[str] = Field(default_factory=list)
    score_breakdown: Dict[str, float] = Field(default_factory=dict)
    validation_steps: List[Dict[str, Any]] = Field(default_factory=list)
    is_applied: bool = False
    is_saved: bool = False
    is_locked: bool = False
    locked_reason: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class JobBookmarkResponse(BaseModel):
    job_id: uuid.UUID
    is_saved: bool


class JobListResponse(BaseModel):
    items: List[JobResponse]
    total: int
    page: int
    size: int
    pages: int
    unlocked_limit: Optional[int] = None
    locked_count: int = 0


class JobSyncRequest(BaseModel):
    source_code: Optional[str] = None
    query: Optional[str] = "Python"
    location: Optional[str] = None


class JobSyncResponse(BaseModel):
    status: str = "completed"
    source_code: str
    total_fetched: int
    new_jobs: int
    updated_jobs: int
    skipped_jobs: int
    touched_job_ids: List[uuid.UUID] = Field(default_factory=list, exclude=True)
