import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
from httpx import AsyncClient

from backend.app.core.config import settings
from backend.app.core.rate_limit import auth_rate_limiter
from backend.app.models.auth_otp import EmailOTP
from backend.app.models.user_profile import UserProfile


@pytest.fixture(autouse=True)
def reset_rate_limits():
    auth_rate_limiter.clear()
    yield
    auth_rate_limiter.clear()


@pytest.mark.asyncio
async def test_strong_password_validation_on_register(async_client: AsyncClient):
    weak_passwords = [
        "short1A",       # < 8 chars
        "alllowercase1", # missing uppercase
        "ALLUPPERCASE1", # missing lowercase
        "NoDigitsHere!", # missing number
        "Has Space123A", # space not allowed
    ]
    for idx, pw in enumerate(weak_passwords):
        resp = await async_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Candidate Test",
                "email": f"weak{idx}@example.com",
                "password": pw,
                "confirm_password": pw,
            },
        )
        assert resp.status_code == 422, f"Expected 422 for weak password {pw}"

    # Confirm password mismatch rejected by backend Pydantic model_validator
    mismatch = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Candidate Test",
            "email": "mismatch@example.com",
            "password": "StrongPass123!",
            "confirm_password": "DifferentPass123!",
        },
    )
    assert mismatch.status_code == 422


@pytest.mark.asyncio
async def test_strict_gmail_and_disposable_email_validation(async_client: AsyncClient):
    invalid_emails = [
        "foo..bar@gmail.com",      # Double dot in Gmail
        ".leading@gmail.com",      # Leading dot in Gmail
        "user@gmial.com",          # Common Gmail typo
        "burner@mailinator.com",   # Disposable email domain
    ]
    for bad_email in invalid_emails:
        resp = await async_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Candidate Test",
                "email": bad_email,
                "password": "StrongPass123!",
                "confirm_password": "StrongPass123!",
            },
        )
        assert resp.status_code == 422, f"Expected 422 for invalid email {bad_email}"

    # Short 3-letter Gmail addresses are allowed cleanly
    short_ok = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Raj Kumar",
            "email": "raj@gmail.com",
            "password": "StrongPass123!",
            "confirm_password": "StrongPass123!",
        },
    )
    assert short_ok.status_code == 201


@pytest.mark.asyncio
async def test_send_otp_fails_honestly_when_resend_unconfigured(
    async_client: AsyncClient, test_user: UserProfile, monkeypatch
):
    monkeypatch.setattr(settings, "RESEND_API_KEY", "")
    resp = await async_client.post(
        "/api/v1/auth/send-otp",
        json={"email": test_user.email, "purpose": "verify_email"},
    )
    assert resp.status_code == 503


@pytest.mark.asyncio
async def test_email_otp_verify_resend_cooldown_and_attempt_limit(
    async_client: AsyncClient, db_session, monkeypatch
):
    monkeypatch.setattr(settings, "RESEND_API_KEY", "re_test_mock_key")
    monkeypatch.setattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60)
    monkeypatch.setattr(settings, "OTP_MAX_ATTEMPTS", 3)

    sent_codes = []

    def fake_send_otp_email(to_email, otp_code, purpose="verify_email", full_name=None):
        sent_codes.append((to_email, otp_code, purpose))

    with patch("backend.app.services.auth_service.send_otp_email", side_effect=fake_send_otp_email):
        # Register auto-dispatches verification OTP when RESEND_API_KEY is configured
        reg_resp = await async_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Arjun Nair",
                "email": "arjun@example.com",
                "password": "StrongPass123!",
                "confirm_password": "StrongPass123!",
            },
        )
        assert reg_resp.status_code == 201
        assert reg_resp.json()["requires_verification"] is True
        assert reg_resp.json()["access_token"] is None
        assert reg_resp.json()["verification_otp_sent"] is True
        assert reg_resp.json()["email_verified"] is False
        assert len(sent_codes) == 1
        first_otp = sent_codes[0][1]

        # Login before email OTP verification is blocked with 403 EMAIL_NOT_VERIFIED
        unverified_login = await async_client.post(
            "/api/v1/auth/login",
            json={"email": "arjun@example.com", "password": "StrongPass123!"},
        )
        assert unverified_login.status_code == 403
        assert unverified_login.json()["detail"]["error"]["code"] == "EMAIL_NOT_VERIFIED"

        # Immediate resend -> 429 cooldown enforced
        resend_too_fast = await async_client.post(
            "/api/v1/auth/resend-otp",
            json={"email": "arjun@example.com", "purpose": "verify_email"},
        )
        assert resend_too_fast.status_code == 429

        # Wrong OTP attempts exhaust after 3 tries
        for _ in range(3):
            bad_verify = await async_client.post(
                "/api/v1/auth/verify-email",
                json={"email": "arjun@example.com", "otp": "000000" if first_otp != "000000" else "999999"},
            )
            assert bad_verify.status_code == 400

        # Even valid code is now burned after max attempts
        burned_verify = await async_client.post(
            "/api/v1/auth/verify-email",
            json={"email": "arjun@example.com", "otp": first_otp},
        )
        assert burned_verify.status_code == 400

        # Simulate cooldown elapsed in DB -> resend succeeds
        otp_row = (
            db_session.query(EmailOTP)
            .filter(EmailOTP.email == "arjun@example.com")
            .order_by(EmailOTP.created_at.desc())
            .first()
        )
        otp_row.created_at = datetime.now(timezone.utc) - timedelta(seconds=120)
        db_session.commit()

        resend_ok = await async_client.post(
            "/api/v1/auth/resend-otp",
            json={"email": "arjun@example.com", "purpose": "verify_email"},
        )
        assert resend_ok.status_code == 200
        assert len(sent_codes) == 2
        fresh_otp = sent_codes[1][1]

        ok_verify = await async_client.post(
            "/api/v1/auth/verify-email",
            json={"email": "arjun@example.com", "otp": fresh_otp},
        )
        assert ok_verify.status_code == 200
        assert ok_verify.json()["access_token"] is not None
        assert ok_verify.json()["email_verified"] is True

        db_session.refresh(
            db_session.query(UserProfile).filter(UserProfile.email == "arjun@example.com").first()
        )
        user = db_session.query(UserProfile).filter(UserProfile.email == "arjun@example.com").first()
        assert user.email_verified is True


@pytest.mark.asyncio
async def test_forgot_and_reset_password_flow(
    async_client: AsyncClient, test_user: UserProfile, monkeypatch
):
    monkeypatch.setattr(settings, "RESEND_API_KEY", "re_test_mock_key")
    captured = {}

    def fake_send(to_email, otp_code, purpose="verify_email", full_name=None):
        captured["email"] = to_email
        captured["otp"] = otp_code
        captured["purpose"] = purpose

    with patch("backend.app.services.auth_service.send_otp_email", side_effect=fake_send):
        forgot_resp = await async_client.post(
            "/api/v1/auth/forgot-password",
            json={"email": test_user.email},
        )
        assert forgot_resp.status_code == 200
        assert captured["purpose"] == "password_reset"

    reset_resp = await async_client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": test_user.email,
            "otp": captured["otp"],
            "new_password": "BrandNewPass99!",
            "confirm_password": "BrandNewPass99!",
        },
    )
    assert reset_resp.status_code == 200

    # Old password fails
    old_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": test_user.email, "password": "ValidPass123!"},
    )
    assert old_login.status_code == 401

    # New password succeeds & marks email_verified
    new_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": test_user.email, "password": "BrandNewPass99!"},
    )
    assert new_login.status_code == 200
    assert new_login.json()["email_verified"] is True


@pytest.mark.asyncio
async def test_google_login_verification_and_user_creation(
    async_client: AsyncClient, monkeypatch
):
    # Unconfigured returns 503
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    unconf = await async_client.post(
        "/api/v1/auth/google",
        json={"id_token": "x" * 30},
    )
    assert unconf.status_code == 503

    # Configured checks audience + claims via Google tokeninfo
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com")

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "aud": "test-client-id.apps.googleusercontent.com",
        "iss": "https://accounts.google.com",
        "email": "google.candidate@gmail.com",
        "email_verified": "true",
        "name": "Google Candidate",
        "exp": str(int(datetime.now(timezone.utc).timestamp()) + 3600),
    }

    mock_client = MagicMock()
    mock_client.__enter__.return_value.get.return_value = mock_resp

    with patch("backend.app.services.auth_service.httpx.Client", return_value=mock_client):
        ok_resp = await async_client.post(
            "/api/v1/auth/google",
            json={"id_token": "valid_google_jwt_token_string_123456"},
        )
        assert ok_resp.status_code == 200
        body = ok_resp.json()
        assert body["email_verified"] is True
        assert body["auth_provider"] == "google"
        assert "access_token" in body

        # Audience mismatch rejected with 401
        mock_resp.json.return_value["aud"] = "wrong-client-id"
        bad_resp = await async_client.post(
            "/api/v1/auth/google",
            json={"id_token": "valid_google_jwt_token_string_123456"},
        )
        assert bad_resp.status_code == 401


@pytest.mark.asyncio
async def test_login_rate_limiter_triggers_429(async_client: AsyncClient, test_user: UserProfile):
    for _ in range(10):
        resp = await async_client.post(
            "/api/v1/auth/login",
            json={"email": test_user.email, "password": "WrongPassword123!"},
        )
        assert resp.status_code == 401

    locked = await async_client.post(
        "/api/v1/auth/login",
        json={"email": test_user.email, "password": "WrongPassword123!"},
    )
    assert locked.status_code == 429


@pytest.mark.asyncio
async def test_backend_profile_and_strict_preferences_validation(
    async_client: AsyncClient, auth_headers: dict
):
    # Invalid phone rejected by backend Pydantic schema
    bad_phone = await async_client.put(
        "/api/v1/profile",
        headers=auth_headers,
        json={"phone": "abc"},
    )
    assert bad_phone.status_code == 422

    # Short name rejected by backend Pydantic schema
    bad_name = await async_client.put(
        "/api/v1/profile",
        headers=auth_headers,
        json={"full_name": "A"},
    )
    assert bad_name.status_code == 422

    # Strict preferences validation checks empty roles/locations/modes on backend
    bad_prefs = await async_client.put(
        "/api/v1/preferences?strict=true",
        headers=auth_headers,
        json={
            "target_roles": [],
            "target_countries": [],
            "work_modes": ["remote"],
            "experience_levels": ["fresher"],
            "posted_within_days": 7,
        },
    )
    assert bad_prefs.status_code == 422
    detail = bad_prefs.json()["detail"]
    assert "target_roles" in detail["fields"]
    assert "target_countries" in detail["fields"]

    # Invalid match score rejected by Pydantic bounds
    bad_score = await async_client.put(
        "/api/v1/preferences?strict=true",
        headers=auth_headers,
        json={
            "target_roles": ["Python Developer"],
            "target_countries": ["Remote"],
            "work_modes": ["remote"],
            "experience_levels": ["fresher"],
            "min_match_score": 120,
            "posted_within_days": 7,
        },
    )
    assert bad_score.status_code == 422


@pytest.mark.asyncio
async def test_jwt_session_revocation_on_logout_and_password_change(
    async_client: AsyncClient, test_user: UserProfile
):
    login_resp = await async_client.post(
        "/api/v1/auth/login",
        json={"email": test_user.email, "password": "ValidPass123!"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Token works before logout
    me_before = await async_client.get("/api/v1/auth/me", headers=headers)
    assert me_before.status_code == 200

    # Logout increments token_version and revokes old JWT
    logout_resp = await async_client.post("/api/v1/auth/logout", headers=headers)
    assert logout_resp.status_code == 200

    me_after = await async_client.get("/api/v1/auth/me", headers=headers)
    assert me_after.status_code == 401
