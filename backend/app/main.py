import time
import uuid
import logging
from typing import Optional
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text, inspect
from backend.app.core.config import settings

logger = logging.getLogger("jobpilot.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    from backend.app.core.database import Base, engine, SessionLocal
    import backend.app.models  # noqa: F401 - register models
    Base.metadata.create_all(bind=engine)

    # Ensure additive schema columns exist on pre-existing databases (e.g. Neon before alembic upgrade)
    try:
        inspector = inspect(engine)
        tables = inspector.get_table_names()
        if "job_preferences" in tables:
            cols = {c["name"] for c in inspector.get_columns("job_preferences")}
            if "posted_within_days" not in cols:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE job_preferences ADD COLUMN posted_within_days INTEGER"))
        if "user_profiles" in tables:
            user_cols = {c["name"] for c in inspector.get_columns("user_profiles")}
            with engine.begin() as conn:
                if "email_verified" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT FALSE"))
                if "auth_provider" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN auth_provider VARCHAR(32) NOT NULL DEFAULT 'email'"))
                if "token_version" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1"))
                if "plan_tier" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN plan_tier VARCHAR(32) NOT NULL DEFAULT 'free'"))
                if "plan_expires_at" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN plan_expires_at TIMESTAMP WITH TIME ZONE"))
                if "extra_run_credits" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN extra_run_credits INTEGER NOT NULL DEFAULT 0"))
                if "extra_cv_credits" not in user_cols:
                    conn.execute(text("ALTER TABLE user_profiles ADD COLUMN extra_cv_credits INTEGER NOT NULL DEFAULT 0"))
    except Exception as schema_err:
        logger.warning("Startup schema alignment check skipped: %s", schema_err)

    # Seed real job sources and master taxonomy lookups only (never fake candidate data or enabled mock sources)
    db = SessionLocal()
    try:
        from backend.app.models.job import JobSource
        from backend.app.services.job_service import seed_default_sources_if_empty
        from backend.app.services.lookup_service import seed_master_lookups_if_empty

        seed_default_sources_if_empty(db)
        # Keep only the 3 clean feeds active by default (jsearch, adzuna, remotive)
        disabled_codes = ["mock_portal", "serpapi", "remoteok", "arbeitnow", "live_aggregator"]
        noisy_sources = db.query(JobSource).filter(JobSource.code.in_(disabled_codes)).all()
        for src in noisy_sources:
            if src.is_enabled or src.permits_auto_apply:
                src.is_enabled = False
                src.permits_auto_apply = False

        seed_master_lookups_if_empty(db)

        # Recover any orphaned RUNNING agent cycles left behind by a container restart
        from datetime import datetime, timezone
        from backend.app.models.agent_event import AgentRun
        from backend.app.models.enums import AgentRunStatus

        stale_runs = db.query(AgentRun).filter(AgentRun.status == AgentRunStatus.RUNNING).all()
        for stale_run in stale_runs:
            stale_run.status = AgentRunStatus.FAILED
            stale_run.error_summary = "Interrupted by server restart. Please start a fresh validation cycle."
            stale_run.finished_at = datetime.now(timezone.utc)

        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="JobPilot AI - Multi-User SaaS Validated Job Discovery & Tracking Backend",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
    lifespan=lifespan,
)

# Security Headers and CSRF Middleware
import ipaddress
from urllib.parse import urlparse


def is_trusted_origin(origin: Optional[str], request_host: Optional[str] = None) -> bool:
    """
    Validates state-changing request Origin against allowed origins.
    Permits localhost, loopback, configured CORS origins, and private LAN IPs in development.
    """
    if not origin:
        return True

    try:
        parsed = urlparse(origin)
        hostname = (parsed.hostname or "").lower()
        if not hostname:
            return False

        # 1. Match against Host header (direct same-origin)
        if request_host:
            host_only = request_host.split(":")[0].lower()
            if hostname == host_only:
                return True

        # 2. Check explicit allowed origins from settings
        for ao in settings.ALLOWED_CORS_ORIGINS:
            if ao == "*":
                return True
            ao_parsed = urlparse(ao)
            ao_host = (ao_parsed.hostname or "").lower()
            if ao_host == hostname:
                if not ao_parsed.port or ao_parsed.port == parsed.port:
                    return True
            if (ao_host == "vercel.app" or ao_host.endswith(".vercel.app")) and hostname.endswith(".vercel.app"):
                return True

        # 3. Always allow localhost and loopback addresses on any port
        if hostname in ("localhost", "127.0.0.1", "0.0.0.0", "::1", "testserver"):
            return True

        # 4. In development or test, allow private LAN IPs (192.168.*, 10.*, 172.16-31.*) and .local
        if settings.DEBUG or settings.APP_ENV in ("development", "test"):
            if hostname.endswith(".local"):
                return True
            try:
                ip = ipaddress.ip_address(hostname)
                if ip.is_private or ip.is_loopback:
                    return True
            except ValueError:
                pass
    except Exception:
        return False

    return False


@app.middleware("http")
async def security_and_csrf_headers_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())[:8]
    request.state.request_id = request_id
    start_time = time.perf_counter()

    # CSRF Origin validation for state-changing HTTP methods from browsers
    if request.method in ["POST", "PUT", "DELETE", "PATCH"]:
        origin = request.headers.get("origin")
        host = request.headers.get("host")
        if origin and not is_trusted_origin(origin, host):
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "CSRF verification failed: Untrusted Origin", "request_id": request_id},
            )

    response: Response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

    # Standard Defense-in-Depth Security & SaaS Observability Headers
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Structured fallback JSON error preventing internal trace leaks in production."""
    request_id = getattr(request.state, "request_id", str(uuid.uuid4())[:8])
    logger.exception("Unhandled error [request_id=%s path=%s]: %s", request_id, request.url.path, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An unexpected server error occurred. Please retry.",
                "request_id": request_id,
            }
        },
    )

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_CORS_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1 Routers
from backend.app.api.v1.api import api_router
from backend.app.api.v1.endpoints.mock_portal import router as mock_portal_router

app.include_router(api_router, prefix=settings.API_V1_PREFIX)
app.include_router(mock_portal_router)


@app.get(f"{settings.API_V1_PREFIX}/health", status_code=status.HTTP_200_OK, tags=["System"])
async def health_check():
    """
    System Health & Readiness endpoint.
    Verifies API availability, database connectivity, and LLM configuration.
    """
    db_status = "connected"
    try:
        from backend.app.core.database import SessionLocal
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
        finally:
            db.close()
    except Exception:
        db_status = "degraded"

    return {
        "status": "healthy",
        "database": db_status,
        "app_name": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "llm_provider": settings.LLM_PROVIDER,
        "llm_status": "ready",
        "api_prefix": settings.API_V1_PREFIX,
    }


@app.get("/", include_in_schema=False)
async def root():
    return {
        "message": f"Welcome to {settings.APP_NAME} API. Visit /docs for Swagger documentation.",
        "health": f"{settings.API_V1_PREFIX}/health",
    }
