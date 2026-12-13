from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class PlanCatalogItem(BaseModel):
    id: str
    name: str
    price_inr: int
    billing_type: str
    tagline: str
    daily_runs: int
    extra_runs: int = 0
    jobs_per_run: int
    cv_limit: int
    features: List[str]
    highlighted: bool = False


class PlanStatusResponse(BaseModel):
    plan_tier: str
    plan_name: str
    plan_expires_at: Optional[datetime] = None
    cv_used: int
    cv_limit: int
    daily_runs_used: int
    daily_runs_limit: int
    extra_run_credits: int
    jobs_per_run_limit: int
    next_daily_reset_seconds: Optional[int] = None
    razorpay_enabled: bool = False
    razorpay_key_id: Optional[str] = None
    plans: List[PlanCatalogItem]


class CheckoutOrderRequest(BaseModel):
    plan_id: Literal["sprint", "pro"]


class CheckoutOrderResponse(BaseModel):
    order_id: str
    amount_paise: int
    currency: str = "INR"
    key_id: str
    plan_id: str
    plan_name: str
    user_email: str
    user_name: str


class VerifyPaymentRequest(BaseModel):
    plan_id: Literal["sprint", "pro"]
    razorpay_order_id: str = Field(..., min_length=6, max_length=128)
    razorpay_payment_id: str = Field(..., min_length=6, max_length=128)
    razorpay_signature: str = Field(..., min_length=16, max_length=256)
