import hashlib
import hmac
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.agent_event import AgentRun
from backend.app.models.billing import BillingTransaction
from backend.app.models.enums import AgentRunStatus
from backend.app.models.resume import Resume
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.billing import (
    CheckoutOrderResponse,
    PlanCatalogItem,
    PlanStatusResponse,
    VerifyPaymentRequest,
)

logger = logging.getLogger("jobpilot.billing")

RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders"

PLAN_CATALOG = [
    PlanCatalogItem(
        id="free",
        name="Starter Free",
        price_inr=0,
        billing_type="free",
        tagline="Daily real matches without pressure",
        daily_runs=1,
        extra_runs=0,
        jobs_per_run=10,
        cv_limit=2,
        features=[
            "2 CV uploads included",
            "1 live search run every 24h",
            "Top 10 best-matching unique jobs per run",
            "Track applications & official apply links",
        ],
        highlighted=False,
    ),
    PlanCatalogItem(
        id="sprint",
        name="Sprint Pack",
        price_inr=149,
        billing_type="one_time",
        tagline="Pay once via UPI/Card — no recurring subscription",
        daily_runs=1,
        extra_runs=10,
        jobs_per_run=10,
        cv_limit=7,
        features=[
            "+10 anytime extra runs (no 24h wait)",
            "Top 10 best-matching unique jobs per run",
            "+5 extra CV upload slots",
            "Zero duplicates across consecutive runs",
        ],
        highlighted=True,
    ),
    PlanCatalogItem(
        id="pro",
        name="Pro Career",
        price_inr=299,
        billing_type="monthly",
        tagline="Built for active job seekers & placement drives",
        daily_runs=5,
        extra_runs=0,
        jobs_per_run=15,
        cv_limit=15,
        features=[
            "Up to 5 live search runs per day",
            "Top 15 best-matching unique jobs per run",
            "15 CV uploads per month",
            "Zero duplicates across consecutive runs",
        ],
        highlighted=False,
    ),
]


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def is_razorpay_configured() -> bool:
    return bool((settings.RAZORPAY_KEY_ID or "").strip() and (settings.RAZORPAY_KEY_SECRET or "").strip())


def get_effective_plan_tier(user: UserProfile) -> str:
    tier = (getattr(user, "plan_tier", "free") or "free").lower()
    if tier == "pro":
        exp = getattr(user, "plan_expires_at", None)
        if exp is None or _as_utc(exp) >= datetime.now(timezone.utc):
            return "pro"
    if (getattr(user, "extra_run_credits", 0) or 0) > 0 or tier == "sprint":
        return "sprint"
    return "free"


def get_plan_limits(user: UserProfile) -> dict:
    tier = get_effective_plan_tier(user)
    extra_runs = max(0, int(getattr(user, "extra_run_credits", 0) or 0))
    extra_cvs = max(0, int(getattr(user, "extra_cv_credits", 0) or 0))

    if tier == "pro":
        return {
            "tier": "pro",
            "name": "Pro Career",
            "daily_runs_limit": 5,
            "jobs_per_run_limit": 15,
            "cv_limit": 15 + extra_cvs,
            "extra_run_credits": extra_runs,
        }
    if tier == "sprint":
        return {
            "tier": "sprint",
            "name": "Sprint Pack",
            "daily_runs_limit": 1,
            "jobs_per_run_limit": 10,
            "cv_limit": 2 + extra_cvs,
            "extra_run_credits": extra_runs,
        }
    return {
        "tier": "free",
        "name": "Starter Free",
        "daily_runs_limit": 1,
        "jobs_per_run_limit": 10,
        "cv_limit": 2 + extra_cvs,
        "extra_run_credits": extra_runs,
    }


def _count_runs_last_24h(db: Session, user_id: uuid.UUID):
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=24)
    recent_runs = (
        db.query(AgentRun)
        .filter(
            AgentRun.user_profile_id == user_id,
            AgentRun.started_at >= cutoff,
            AgentRun.status != AgentRunStatus.FAILED,
        )
        .order_by(AgentRun.started_at.asc())
        .all()
    )
    oldest_reset_sec: Optional[int] = None
    if recent_runs:
        reset_at = _as_utc(recent_runs[0].started_at) + timedelta(hours=24)
        oldest_reset_sec = max(60, int((reset_at - now).total_seconds()))
    return len(recent_runs), oldest_reset_sec


def get_plan_status(db: Session, user: UserProfile) -> PlanStatusResponse:
    limits = get_plan_limits(user)
    cv_used = db.query(Resume).filter(Resume.user_profile_id == user.id).count()
    daily_used, reset_sec = _count_runs_last_24h(db, user.id)

    return PlanStatusResponse(
        plan_tier=limits["tier"],
        plan_name=limits["name"],
        plan_expires_at=getattr(user, "plan_expires_at", None) if limits["tier"] == "pro" else None,
        cv_used=cv_used,
        cv_limit=limits["cv_limit"],
        daily_runs_used=daily_used,
        daily_runs_limit=limits["daily_runs_limit"],
        extra_run_credits=limits["extra_run_credits"],
        jobs_per_run_limit=limits["jobs_per_run_limit"],
        next_daily_reset_seconds=reset_sec if daily_used >= limits["daily_runs_limit"] else None,
        razorpay_enabled=is_razorpay_configured(),
        razorpay_key_id=(settings.RAZORPAY_KEY_ID or "").strip() or None,
        plans=PLAN_CATALOG,
    )


def enforce_cv_upload_quota(db: Session, user: UserProfile) -> None:
    limits = get_plan_limits(user)
    cv_used = db.query(Resume).filter(Resume.user_profile_id == user.id).count()
    if cv_used >= limits["cv_limit"]:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "error": {
                    "code": "CV_LIMIT_REACHED",
                    "message": (
                        f"You've used all {limits['cv_limit']} CV slots on {limits['name']}. "
                        "Delete an older CV or unlock +5 CV slots with Sprint Pack (₹149)."
                    ),
                    "upgrade_required": True,
                }
            },
        )


def check_and_consume_run_quota(db: Session, user: UserProfile) -> dict:
    """
    Non-frustrating run quota:
    1) Uses free/pro daily quota first.
    2) If daily quota reached and user has extra_run_credits, consumes 1 credit.
    3) Otherwise returns friendly HTTP 402 with exact next reset countdown.
    """
    limits = get_plan_limits(user)
    daily_used, reset_sec = _count_runs_last_24h(db, user.id)

    if daily_used < limits["daily_runs_limit"]:
        return {"source": "daily_quota", "jobs_limit": limits["jobs_per_run_limit"]}

    extra = int(getattr(user, "extra_run_credits", 0) or 0)
    if extra > 0:
        user.extra_run_credits = extra - 1
        db.commit()
        return {"source": "extra_credit", "jobs_limit": max(25, limits["jobs_per_run_limit"])}

    hours = (reset_sec or 3600) // 3600
    mins = ((reset_sec or 3600) % 3600) // 60
    wait_label = f"{hours}h {mins}m" if hours > 0 else f"{max(1, mins)}m"

    raise HTTPException(
        status_code=status.HTTP_402_PAYMENT_REQUIRED,
        detail={
            "error": {
                "code": "DAILY_RUN_LIMIT_REACHED",
                "message": (
                    f"Today's free run is used (next free run in {wait_label}). "
                    "Grab 10 anytime runs with Sprint Pack (₹149) or upgrade to Pro."
                ),
                "upgrade_required": True,
                "retry_in_seconds": reset_sec,
            }
        },
    )


def create_razorpay_order(user: UserProfile, plan_id: str) -> CheckoutOrderResponse:
    if not is_razorpay_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payment checkout is not configured yet on the server (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).",
        )

    plan = next((p for p in PLAN_CATALOG if p.id == plan_id and p.price_inr > 0), None)
    if not plan:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported plan selected.")

    amount_paise = plan.price_inr * 100
    key_id = settings.RAZORPAY_KEY_ID.strip()
    key_secret = settings.RAZORPAY_KEY_SECRET.strip()
    receipt = f"jp_{str(user.id)[:8]}_{int(datetime.now(timezone.utc).timestamp())}"

    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(
                RAZORPAY_ORDERS_URL,
                auth=(key_id, key_secret),
                json={
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": receipt,
                    "notes": {"user_id": str(user.id), "plan_id": plan.id},
                },
            )
    except httpx.HTTPError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach payment gateway. Please try again shortly.",
        )

    if resp.status_code not in (200, 201):
        logger.error("Razorpay order creation failed status=%s", resp.status_code)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not initialize payment order. Please check Razorpay credentials.",
        )

    order = resp.json()
    return CheckoutOrderResponse(
        order_id=order["id"],
        amount_paise=order.get("amount", amount_paise),
        currency=order.get("currency", "INR"),
        key_id=key_id,
        plan_id=plan.id,
        plan_name=plan.name,
        user_email=user.email,
        user_name=user.full_name,
    )


def verify_and_apply_razorpay_payment(
    db: Session,
    user: UserProfile,
    payload: VerifyPaymentRequest,
) -> PlanStatusResponse:
    if not is_razorpay_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payment verification unavailable (Razorpay not configured).",
        )

    plan = next((p for p in PLAN_CATALOG if p.id == payload.plan_id and p.price_inr > 0), None)
    if not plan:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported plan.")

    existing_tx = (
        db.query(BillingTransaction)
        .filter(BillingTransaction.razorpay_payment_id == payload.razorpay_payment_id)
        .first()
    )
    if existing_tx:
        return get_plan_status(db, user)

    secret = settings.RAZORPAY_KEY_SECRET.strip().encode("utf-8")
    msg = f"{payload.razorpay_order_id}|{payload.razorpay_payment_id}".encode("utf-8")
    expected_sig = hmac.new(secret, msg, hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected_sig, payload.razorpay_signature.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment signature verification failed.",
        )

    tx = BillingTransaction(
        id=uuid.uuid4(),
        user_profile_id=user.id,
        plan_id=plan.id,
        amount_paise=plan.price_inr * 100,
        currency="INR",
        razorpay_order_id=payload.razorpay_order_id,
        razorpay_payment_id=payload.razorpay_payment_id,
        status="paid",
    )
    db.add(tx)

    now = datetime.now(timezone.utc)
    if plan.id == "sprint":
        user.extra_run_credits = int(getattr(user, "extra_run_credits", 0) or 0) + 10
        user.extra_cv_credits = int(getattr(user, "extra_cv_credits", 0) or 0) + 5
        if get_effective_plan_tier(user) != "pro":
            user.plan_tier = "sprint"
    elif plan.id == "pro":
        user.plan_tier = "pro"
        base_dt = now
        if getattr(user, "plan_expires_at", None) and _as_utc(user.plan_expires_at) > now:
            base_dt = _as_utc(user.plan_expires_at)
        user.plan_expires_at = base_dt + timedelta(days=30)

    db.commit()
    db.refresh(user)
    return get_plan_status(db, user)
