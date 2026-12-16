# JobPilot AI

[![Python](https://img.shields.io/badge/Python-3.11%20%7C%203.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://neon.tech/)
[![Pytest](https://img.shields.io/badge/Pytest-94%2F94%20Passed-10B981)](#testing)
[![Vitest](https://img.shields.io/badge/Vitest-7%2F7%20Passed-6E9F18)](#testing)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B)](https://opensource.org/licenses/MIT)

**Full-stack AI web platform for real-time worldwide job discovery, deterministic 3-layer eligibility validation, CV-grounded application tracking, and Razorpay plan quotas — built with zero mock data and zero AI hallucination.**

---

## Why JobPilot AI?

Job seekers waste hours sorting through expired listings, mismatched seniority roles, and noisy job boards, while generic AI tools often fabricate resume claims. JobPilot AI enforces strict architectural guarantees:

- **Zero Hallucination:** Uploaded CVs (`.pdf`, `.docx`, `.txt`) are parsed into structured facts that candidates must explicitly review and confirm before matching or tailoring.
- **Zero Mock Data in Production:** Every discovered opening passes strict official URL validation (`is_valid_external_job_url`) across configured feeds (`JSearch`, `Adzuna`, `Remotive`, with modular adapters for `SerpApi Google Jobs`, `RemoteOK`, `Arbeitnow`, and `JobSpy`).
- **Deterministic Validation Over Prompt Guesswork:** Eligibility checks, pre-DB screening, and CV match scoring (`0–100%`) execute in deterministic Python rather than opaque LLM guesses.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + Vite SPA<br/>(Vercel)"] -->|HTTPS REST + JWT| API["FastAPI Backend<br/>(Render Docker)"]
    API -->|Auth & OTP| Auth["Resend Email OTP • Google OAuth<br/>Token Revocation • Rate Limiter"]
    API -->|SQLAlchemy 2.0 + Alembic| DB[("Neon PostgreSQL")]
    API -->|Raw CV Upload| Storage[("Cloudinary Storage")]
    API -->|Wave-Budgeted Plan| Feeds["Live Job APIs<br/>JSearch • Adzuna • Remotive"]
    Feeds -->|Normalized Jobs| Gate["3-Layer Validation Engine<br/>URL + Criteria → Profile → CV Score"]
    Gate -->|Validated Matches| UI
```

---

## Key Engineering Highlights

1. **Wave-Budgeted Live Discovery & 3-Layer Deterministic Gate ([matching_engine.py](backend/app/services/matching_engine.py), [agent_service.py](backend/app/services/agent_service.py)):**
   - **Targeted Query Planner:** Combines verified CV skills with user preferences (`target_roles`, `target_countries`, `work_modes`, `experience_levels`, `posted_within_days`) across budgeted API waves with early-stop cap (`limit`) and live mid-wave stop cancellation.
   - **Gate 1 — Criteria & Link Integrity:** Filters invalid/placeholder links, stale postings (`1`/`3`/`7`/`30` days), excluded companies, and mismatched roles or locations.
   - **Gate 2 — Profile Eligibility:** Checks seniority tier (`fresher`, `junior`, `mid`, `senior`) and work authorization rules.
   - **Gate 3 — Weighted CV Alignment (`0–100%`):** Scores verified overlap across **Skills (`40%`)**, **Role Alignment (`25%`)**, **Experience Fit (`15%`)**, **Location/Mode (`10%`)**, and **Education (`10%`)**.
2. **Production Auth, Real Email OTP & Session Revocation ([auth_service.py](backend/app/services/auth_service.py), [email_service.py](backend/app/services/email_service.py), [security.py](backend/app/core/security.py)):**
   - **Mandatory Email OTP Verification:** Powered by Resend HTTPS API with custom domain DKIM/SPF (`email_otps` table stores HMAC-SHA256 hashed 6-digit CSPRNG codes with 10-minute TTL, max attempt lockout, and 60s resend cooldown).
   - **Forgot & Reset Password + Google Sign-In:** Full OTP password reset flow and Google Identity Services (`id_token` server-side verification via Google `tokeninfo`).
   - **JWT Revocation (`token_version`) & Rate Limiting:** Server-side `token_version` invalidates prior sessions immediately on `POST /auth/logout`, password change, and password reset; sliding-window limiter (`429`) protects login, signup, and OTP routes ([rate_limit.py](backend/app/core/rate_limit.py)).
   - **Authoritative Backend Pydantic v2 Validation:** Enforces strong password complexity, `confirm_password` matching, strict email hygiene (anti-typo & disposable-domain blocks), phone format, and `PUT /preferences?strict=true` structured field errors.
3. **Multi-Tenant Security & Observability ([main.py](backend/app/main.py)):**
   - Complete per-user isolation (`user_profile_id`) across profiles, CVs, search preferences, saved bookmarks (`saved_jobs`), matches, agent runs, and applications.
   - Origin CSRF validation, security headers, structured error envelopes, and `X-Request-ID` / `X-Process-Time-Ms` headers.
4. **Modern React Workspace & 6-Box OTP UI ([frontend/src/](frontend/src/)):**
   - Clean 5-step workflow (`1. CV & Profile` → `2. Search & Rules` → `3. Agent Execution` → `4. Validated Jobs` → `5. Applications`), skeleton loaders, animated pipeline showcase, and a reusable 6-digit OTP box input (`OtpBoxInput`).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18 (JavaScript), Vite 5, Tailwind CSS, Axios, Lucide Icons, Vitest + React Testing Library (Vercel) |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic (`0001`–`0006`), HTTPX, Bcrypt, PyJWT/Jose (Render Docker) |
| **Database & Storage** | Neon Serverless PostgreSQL (`JSONB`, UUIDs), Cloudinary Raw Storage |
| **Auth & Email** | Resend Transactional Email API, Google Identity Services (OAuth 2.0 ID Tokens) |
| **Job Feeds & AI** | JSearch (RapidAPI), Adzuna, Remotive, SerpApi, RemoteOK, Arbeitnow, JobSpy; Gemini / Groq / OpenAI |
| **CI & Verification** | GitHub Actions (`pytest` + `vitest` + `vite build`) |

---

## Project Structure

```text
jobpilot-ai/
├── .github/workflows/ci.yml      # GitHub Actions (Pytest + Vitest + Vite Build)
├── backend/
│   ├── alembic/versions/         # DB migrations (0001 through 0006)
│   ├── app/
│   │   ├── adapters/sources/     # Pluggable live job API adapters
│   │   ├── api/v1/endpoints/     # Auth, Profile, Preferences, Resumes, Agent, Jobs, Matches, Applications, Billing
│   │   ├── core/                 # Config, DB engine, JWT + token_version security, rate limiter
│   │   ├── models/               # SQLAlchemy 2.0 ORM models (including EmailOTP, SavedJob, BillingTransaction)
│   │   ├── schemas/              # Authoritative Pydantic v2 request/response validators
│   │   ├── services/             # Agent wave runner, 3-layer matcher, Resend email OTP, billing/quotas, CV parser, storage
│   │   └── workers/              # Celery async worker setup
│   ├── tests/                    # Automated Pytest suite (94 tests)
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── api/                  # Centralized HTTP client & structured error extractors
│   │   ├── hooks/                # Custom React hooks (useJobPilotWorkspace, useToast)
│   │   ├── components/           # Feature modules (auth, dashboard, profile, agent, jobs, applications, modals)
│   │   └── __tests__/            # Vitest + React Testing Library unit tests
│   └── vite.config.js
├── docs/                         # Architecture, DB, API, MVP & Decision Engine specs
├── render.yaml                   # Render backend deployment blueprint
├── vercel.json                   # Vercel SPA routing & proxy configuration
└── .env.example                  # Complete environment variable template
```

---

## Quick Start

```bash
# 1. Clone & configure environment
git clone https://github.com/AbdulRasheedYP/jobpilot-ai.git && cd jobpilot-ai
cp .env.example .env

# 2. Backend setup
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
alembic upgrade head
uvicorn backend.app.main:app --reload --port 8000

# 3. Frontend setup (new terminal)
cd frontend && npm install && npm run dev
```

See [`.env.example`](.env.example) for optional live keys (`GEMINI_API_KEY`, `JSEARCH_RAPIDAPI_KEY`, `ADZUNA_APP_ID`/`ADZUNA_APP_KEY`, `CLOUDINARY_*`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`).

---

## Testing

```bash
# Backend test suite (isolated in-memory SQLite via conftest.py)
.venv/bin/pytest backend/tests/ -q

# Frontend unit tests (Vitest + React Testing Library)
npm test --prefix frontend

# Frontend production bundle check
npm run build --prefix frontend
```

Verified status: **`94 passed, 0 warnings`** (Backend Pytest) | **`7 passed`** (Frontend Vitest) | **`0 errors`** (Vite Production Build).

---

## Architecture & Spec Docs

- [System Architecture](docs/ARCHITECTURE.md)
- [Decision Engine Spec](docs/DECISION_ENGINE.md)
- [Database Schema](docs/DATABASE.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Product Scope (MVP)](docs/MVP.md)
