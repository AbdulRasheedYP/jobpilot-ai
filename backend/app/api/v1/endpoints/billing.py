from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.api.deps import get_current_user, get_db
from backend.app.models.user_profile import UserProfile
from backend.app.schemas.billing import (
    CheckoutOrderRequest,
    CheckoutOrderResponse,
    PlanStatusResponse,
    VerifyPaymentRequest,
)
from backend.app.services import billing_service

router = APIRouter(prefix="/billing", tags=["Billing & Plans"])


@router.get("/status", response_model=PlanStatusResponse)
def get_billing_status(
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return active SaaS plan, CV/run usage quotas, reset countdown, and plan catalog."""
    return billing_service.get_plan_status(db=db, user=current_user)


@router.post("/checkout", response_model=CheckoutOrderResponse)
def create_checkout_order(
    payload: CheckoutOrderRequest,
    current_user: UserProfile = Depends(get_current_user),
):
    """Initialize a Razorpay checkout order for Sprint Pack or Pro Career."""
    return billing_service.create_razorpay_order(user=current_user, plan_id=payload.plan_id)


@router.post("/verify", response_model=PlanStatusResponse)
def verify_checkout_payment(
    payload: VerifyPaymentRequest,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify Razorpay HMAC signature and apply plan/credit upgrade idempotently."""
    return billing_service.verify_and_apply_razorpay_payment(
        db=db, user=current_user, payload=payload
    )
