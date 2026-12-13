import logging
from typing import Optional
import httpx
from fastapi import HTTPException, status
from backend.app.core.config import settings

logger = logging.getLogger("jobpilot.email")

RESEND_EMAILS_URL = "https://api.resend.com/emails"


def is_email_delivery_configured() -> bool:
    return bool((settings.RESEND_API_KEY or "").strip())


def send_otp_email(
    to_email: str,
    otp_code: str,
    purpose: str = "verify_email",
    full_name: Optional[str] = None,
) -> None:
    """
    Send a transactional 6-digit OTP email through Resend HTTPS API.
    Raises HTTP 503 if email delivery is not configured, or 502 if delivery fails.
    """
    api_key = (settings.RESEND_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error": {
                    "code": "EMAIL_NOT_CONFIGURED",
                    "message": (
                        "Email OTP delivery is not configured on the server yet. "
                        "Please set RESEND_API_KEY in environment variables."
                    ),
                }
            },
        )

    from_email = (settings.RESEND_FROM_EMAIL or "JobPilot AI <onboarding@resend.dev>").strip()
    greeting = f"Hi {full_name.strip()}," if full_name and full_name.strip() else "Hello,"
    ttl = settings.OTP_EXPIRE_MINUTES

    if purpose == "password_reset":
        subject = f"{otp_code} is your JobPilot AI password reset code"
        headline = "Reset your JobPilot AI password"
        intro = "Use the 6-digit verification code below to reset your password:"
    else:
        subject = f"{otp_code} is your JobPilot AI verification code"
        headline = "Verify your JobPilot AI email"
        intro = "Use the 6-digit verification code below to verify your email address:"

    text_body = (
        f"{greeting}\n\n"
        f"{intro}\n\n"
        f"    {otp_code}\n\n"
        f"This code expires in {ttl} minutes. Never share it with anyone.\n"
        f"If you did not request this, you can safely ignore this email.\n\n"
        f"- JobPilot AI Security"
    )

    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f8fafc;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px;">
        <div style="display: inline-block; background: #059669; color: #ffffff; font-weight: 700; font-size: 13px; padding: 6px 12px; border-radius: 8px; margin-bottom: 16px;">
          JobPilot AI
        </div>
        <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 20px;">{headline}</h2>
        <p style="margin: 0 0 18px 0; color: #475569; font-size: 14px; line-height: 1.5;">
          {greeting}<br/>{intro}
        </p>
        <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
          <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #065f46;">
            {otp_code}
          </span>
        </div>
        <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5;">
          This code expires in <strong>{ttl} minutes</strong>. Never share this code with anyone.
          If you did not request this email, please ignore it.
        </p>
      </div>
    </div>
    """

    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(
                RESEND_EMAILS_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": from_email,
                    "to": [to_email],
                    "subject": subject,
                    "text": text_body,
                    "html": html_body,
                },
            )
    except httpx.HTTPError as exc:
        logger.error("Resend network error sending OTP (%s): %s", purpose, type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach email service. Please try again shortly.",
        )

    if resp.status_code not in (200, 201):
        err_msg = "Failed to deliver OTP email."
        try:
            body = resp.json()
            if isinstance(body, dict) and body.get("message"):
                err_msg = str(body["message"])
        except Exception:
            pass
        logger.error("Resend API error (%s) status=%s: %s", purpose, resp.status_code, err_msg)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Email delivery error: {err_msg}",
        )
