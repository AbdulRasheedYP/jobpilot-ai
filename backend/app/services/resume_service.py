import logging
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy.orm import Session
from fastapi import UploadFile, HTTPException, status
from backend.app.core.config import settings
from backend.app.models.resume import Resume
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.resume import ResumeConfirmRequest, ResumeConfirmResponse
from backend.app.services.cv_extractor import extract_text_from_file, extract_facts_with_llm

logger = logging.getLogger(__name__)


def _ensure_dir(path: str):
    os.makedirs(path, exist_ok=True)


def _apply_resume_facts_to_user(
    db: Session,
    user: UserProfile,
    parsed_facts: dict,
    prefer_confirmed: bool = False,
) -> None:
    """Sync structured CV facts onto UserProfile and JobPreference without hallucination."""
    if parsed_facts.get("full_name") and isinstance(parsed_facts["full_name"], str) and parsed_facts["full_name"].strip():
        user.full_name = parsed_facts["full_name"].strip()
    # Keep account login email intact for isolation; store CV contact email in work_authorization metadata
    if parsed_facts.get("email") and isinstance(parsed_facts["email"], str) and parsed_facts["email"].strip():
        auth_meta = dict(user.work_authorization or {})
        auth_meta["contact_email"] = parsed_facts["email"].strip()
        user.work_authorization = auth_meta
    if parsed_facts.get("phone") and isinstance(parsed_facts["phone"], str) and parsed_facts["phone"].strip():
        user.phone = parsed_facts["phone"].strip()
    if parsed_facts.get("current_location") and isinstance(parsed_facts["current_location"], str) and parsed_facts["current_location"].strip():
        user.current_location = parsed_facts["current_location"].strip()

    raw_skills = (
        (parsed_facts.get("confirmed_skills") if prefer_confirmed else None)
        or parsed_facts.get("extracted_skills")
        or []
    )
    if isinstance(raw_skills, list):
        new_skills = []
        for s in raw_skills:
            if isinstance(s, dict):
                s = s.get("name") or s.get("skill") or str(s)
            if not isinstance(s, str) or not s.strip():
                continue
            s_clean = s.strip()
            if not any(isinstance(cs, str) and cs.lower() == s_clean.lower() for cs in new_skills):
                new_skills.append(s_clean)
        user.skills = new_skills

    raw_edu = (
        (parsed_facts.get("confirmed_education") if prefer_confirmed else None)
        or parsed_facts.get("extracted_education")
    )
    if isinstance(raw_edu, list):
        user.education = raw_edu

    raw_exp = (
        (parsed_facts.get("confirmed_experience") if prefer_confirmed else None)
        or parsed_facts.get("extracted_experience")
    )
    if isinstance(raw_exp, list):
        user.experience = raw_exp

    if isinstance(parsed_facts.get("extracted_languages"), list) and parsed_facts["extracted_languages"]:
        user.languages = parsed_facts["extracted_languages"]

    from backend.app.services.preference_service import get_or_create_preferences
    pref = get_or_create_preferences(db=db, user_id=user.id)
    inferred_roles = parsed_facts.get("inferred_target_roles") or []
    if isinstance(inferred_roles, list) and inferred_roles:
        clean_roles = [r.strip() for r in inferred_roles if isinstance(r, str) and r.strip()]
        if clean_roles:
            pref.target_roles = clean_roles


async def save_and_parse_resume(
    db: Session,
    user: UserProfile,
    file: UploadFile,
) -> Resume:
    """Save uploaded CV to disk, extract text, parse structured facts with LLM, and persist to DB."""
    from backend.app.services.billing_service import enforce_cv_upload_quota
    enforce_cv_upload_quota(db, user)

    # Validate extension (with MIME fallback for iOS Files/Safari uploads without extensions)
    file_name = file.filename or "uploaded_resume.pdf"
    ext = os.path.splitext(file_name)[1].lower().replace(".", "")
    if not ext and file.content_type:
        ct = file.content_type.lower()
        if "pdf" in ct:
            ext = "pdf"
        elif "wordprocessingml" in ct or "msword" in ct:
            ext = "docx"
        elif "text/plain" in ct:
            ext = "txt"
    if ext not in ["pdf", "txt", "docx", "md"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format: .{ext}. Please upload a PDF, DOCX, or TXT file.",
        )

    # Read bytes
    content = await file.read()
    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded file is empty.",
        )
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file exceeds the 10MB size limit.",
        )

    # Save via unified storage service (local copy + Cloudinary if configured)
    from backend.app.services.storage_service import storage_service
    storage_result = storage_service.save_file(
        content=content,
        original_filename=file_name,
        content_type=f"application/{ext}" if ext != "txt" else "text/plain",
    )
    file_path = storage_result["local_path"]
    cloud_url = storage_result.get("cloud_url")

    # Extract text & parse facts
    text = extract_text_from_file(content, file_type=ext)
    parsed_facts = await extract_facts_with_llm(text)

    _apply_resume_facts_to_user(db=db, user=user, parsed_facts=parsed_facts, prefer_confirmed=False)

    # Mark previous resumes inactive so the newly uploaded resume is active
    for existing in db.query(Resume).filter(Resume.user_profile_id == user.id).all():
        facts_copy = dict(existing.parsed_facts or {})
        if facts_copy.get("is_active"):
            facts_copy["is_active"] = False
            existing.parsed_facts = facts_copy

    # Clear stale job matches from previous CV so candidate profile is evaluated cleanly
    from backend.app.models.job_match import JobMatch
    db.query(JobMatch).filter(JobMatch.user_profile_id == user.id).delete()

    if cloud_url:
        parsed_facts["cloud_url"] = cloud_url
        parsed_facts["storage_type"] = "cloudinary"

    parsed_facts["is_active"] = True

    # Create Resume DB record
    resume = Resume(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        file_path=cloud_url or file_path,
        file_name=file_name,
        file_type=ext,
        is_original=True,
        parsed_facts=parsed_facts,
        version=1,
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)
    db.refresh(user)
    return resume


def list_resumes(db: Session, user_id: uuid.UUID) -> List[Resume]:
    return (
        db.query(Resume)
        .filter(Resume.user_profile_id == user_id)
        .order_by(Resume.created_at.desc())
        .all()
    )


def get_resume(db: Session, resume_id: uuid.UUID, user_id: uuid.UUID) -> Resume:
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_profile_id == user_id)
        .first()
    )
    if not resume:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume not found",
        )
    return resume


def confirm_resume_facts(
    db: Session,
    resume_id: uuid.UUID,
    user: UserProfile,
    confirmation: ResumeConfirmRequest,
) -> ResumeConfirmResponse:
    """
    Critical Zero-Hallucination Gate:
    Applies confirmed candidate facts from the reviewed resume to the candidate's UserProfile.
    """
    resume = get_resume(db=db, resume_id=resume_id, user_id=user.id)

    # Update resume's parsed facts status
    updated_facts = dict(resume.parsed_facts)
    updated_facts["status"] = "confirmed"
    updated_facts["confirmed_skills"] = confirmation.confirmed_skills
    updated_facts["confirmed_education"] = confirmation.confirmed_education
    updated_facts["confirmed_experience"] = confirmation.confirmed_experience
    resume.parsed_facts = updated_facts

    # Apply confirmed facts directly to UserProfile
    if confirmation.confirmed_skills:
        user.skills = confirmation.confirmed_skills
    if confirmation.confirmed_education:
        user.education = confirmation.confirmed_education
    if confirmation.confirmed_experience:
        user.experience = confirmation.confirmed_experience

    now = datetime.now(timezone.utc)
    db.commit()
    db.refresh(resume)
    db.refresh(user)

    return ResumeConfirmResponse(
        status="confirmed",
        profile_updated=True,
        confirmed_at=now,
    )


def activate_resume(
    db: Session,
    resume_id: uuid.UUID,
    user: UserProfile,
) -> Resume:
    """Switch the candidate's active CV and sync its facts onto UserProfile."""
    target = get_resume(db=db, resume_id=resume_id, user_id=user.id)

    for existing in db.query(Resume).filter(Resume.user_profile_id == user.id).all():
        facts_copy = dict(existing.parsed_facts or {})
        if existing.id == target.id:
            facts_copy["is_active"] = True
            facts_copy["status"] = "confirmed"
            existing.parsed_facts = facts_copy
        elif facts_copy.get("is_active"):
            facts_copy["is_active"] = False
            existing.parsed_facts = facts_copy

    _apply_resume_facts_to_user(
        db=db,
        user=user,
        parsed_facts=dict(target.parsed_facts or {}),
        prefer_confirmed=True,
    )

    db.commit()
    db.refresh(target)
    db.refresh(user)
    return target


def delete_resume(db: Session, resume_id: uuid.UUID, user_id: uuid.UUID) -> None:
    resume = get_resume(db=db, resume_id=resume_id, user_id=user_id)
    # Remove file from disk if exists
    if os.path.exists(resume.file_path):
        try:
            os.remove(resume.file_path)
        except OSError:
            pass

    db.delete(resume)
    db.commit()
