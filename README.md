# JobPilot AI 🚀

[![CI Pipeline](https://github.com/AbdulRasheedYP/jobpilot-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/AbdulRasheedYP/jobpilot-ai/actions)
[![Python Version](https://img.shields.io/badge/python-3.11%20%7C%203.12-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB.svg)](https://react.dev/)
[![Tests](https://img.shields.io/badge/tests-68%2F68%20passed-brightgreen.svg)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Multi-user AI SaaS platform for verified real-time job discovery, deterministic 3-layer eligibility validation, CV-grounded profile matching, and direct employer application tracking.**

JobPilot AI eliminates fake listings, mock placeholders, and noisy job feeds. Each user creates an isolated SaaS account, uploads and confirms their CV facts, configures search criteria backed directly by real job APIs, and receives a strictly validated list of matching live jobs with direct official employer application links.

---

## 🌟 Key Engineering Highlights

- **🛡️ Zero-Hallucination Policy:** Candidate CVs (`.pdf`, `.docx`, `.txt`) are parsed into structured facts via LLMs (Google Gemini / Groq / Ollama) and stored cleanly (Cloudinary in cloud production, local fallback in dev). Every extracted skill, degree, and experience item must be confirmed by the candidate before matching or resume tailoring.
- **🔎 3-Layer Job Validation Pipeline (`validated_only=true`):**
  1. **Step 1 — Real URL & Search Criteria Gate:** Rejects mock/placeholder URLs via `is_valid_external_job_url`, verifies posting freshness (`1`, `3`, `7`, or `30` days), checks target roles, target cities/countries, remote/on-site mode, and excluded companies.
  2. **Step 2 — Profile Eligibility Gate:** Checks candidate experience seniority tier (`fresher`, `junior`, `mid`, `senior`) and work authorization / sponsorship constraints.
  3. **Step 3 — Weighted CV & Profile Match Score (`0–100%`):** Scores verified overlap across **Skills (40%)**, **Role Alignment (25%)**, **Experience Fit (15%)**, **Location & Mode (10%)**, and **Education (10%)**.
- **🌐 Real & Paid Job Search APIs (Zero Mock Feeds):**
  - **JSearch (RapidAPI):** LinkedIn, Indeed, Glassdoor, and ZipRecruiter live postings (`query`, `country`, `date_posted`, `work_from_home`).
  - **SerpApi Google Jobs:** Naukri, Foundit, LinkedIn, and regional boards (`q`, `location`, `gl`, `tbs`).
  - **Adzuna Official API:** Dynamic country routing (`in`, `us`, `gb`, `de`, `ca`, `au`, `sg`, `ae`) with `max_days_old`.
  - **Free Live Feeds:** Remotive, RemoteOK, Arbeitnow, plus JobSpy aggregator fallback (`live_aggregator`).
- **🔐 Multi-Tenant SaaS Isolation:** Sign-up (`POST /auth/register`) and login (`POST /auth/login`) with HS256 JWT tokens isolating profiles, CVs, preferences, matches, applications, and agent runs per user.
- **📊 Modern Sidebar SaaS UI:** Responsive left-sidebar React + JavaScript SPA (`Dashboard`, `Profile & CV`, `Search Settings`, `Validated Jobs`, `Applications Tracker`) with real-time step-by-step match breakdowns and external apply link tracking.

---

## 🏗️ Cloud Architecture & Data Flow

```mermaid
graph TD
    User[Candidate Browser] -->|Vercel SPA| UI[React + Tailwind Dashboard]
    UI -->|HTTPS REST + JWT| API[FastAPI on Render Docker]
    API -->|SQLAlchemy 2.0| DB[(Neon Serverless PostgreSQL)]
    API -->|CV Upload / Fetch| Cloud[(Cloudinary Raw Storage)]

    subgraph Discovery & Real APIs
        Agent[Agent Runner] -->|JSearch / SerpApi / Adzuna| Sources[Permitted Live Job APIs]
        Agent -->|Remotive / RemoteOK / Arbeitnow / JobSpy| Sources
        Sources --> Normalize[Canonical URL Check & Deduplication]
        Normalize --> DB
    end

    subgraph 3-Layer Validation Engine
        DB --> Step1[Step 1: Valid URL, Role, Location, Freshness]
        Step1 -->|Pass| Step2[Step 2: Experience & Work Auth Gate]
        Step2 -->|Pass| Step3[Step 3: 40/25/15/10/10 CV Match Score]
        Step3 -->|Meets Threshold| Match[Validated Match + Official Apply URL]
    end

    Match --> UI
```

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 18, JavaScript (ES6+), Tailwind CSS, Lucide Icons, Vite (Vercel) | Multi-page Sidebar SaaS SPA (zero TypeScript overhead) |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (Render Docker) | Multi-tenant REST API & validation engine |
| **Database** | Neon Serverless PostgreSQL (with `JSONB` & UUIDs), Alembic | Relational & taxonomy storage with automatic SQLite fallback |
| **File Storage** | Cloudinary (Raw PDF/DOCX/TXT) + local filesystem fallback | Cloud-persistent candidate CV storage |
| **AI / LLM** | Google Gemini, Groq, OpenAI-compatible, Ollama | CV extraction, ATS tailoring, screening Q&A drafting |
| **Job Feeds** | JSearch (RapidAPI), SerpApi Google Jobs, Adzuna, Remotive, RemoteOK, Arbeitnow, JobSpy | Real India & international live job ingestion |
| **Background Queue** | Celery 5.4 + Redis 7 (optional worker deployment) | Asynchronous background sync and automation |

---

## 🚀 Quick Start

### 1. Local Development Setup

#### Backend Setup
```bash
git clone https://github.com/AbdulRasheedYP/jobpilot-ai.git
cd jobpilot-ai

cp .env.example .env
# Configure DATABASE_URL, SECRET_KEY, GEMINI_API_KEY / GROQ_API_KEY,
# and optional JSEARCH_RAPIDAPI_KEY / SERPAPI_API_KEY / ADZUNA_APP_ID / CLOUDINARY_*

python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

alembic upgrade head
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### Frontend Setup (in a separate terminal)
```bash
cd frontend
npm install
npm run dev
# Vite runs at http://localhost:5173
```

### 2. Cloud Production Deployment (Render + Vercel + Neon + Cloudinary)
- **Database:** Provision a **Neon PostgreSQL** database and set `DATABASE_URL` (uses `connect_timeout=15` for smooth scale-to-zero wakeups).
- **Backend (Render):** Blueprint defined in [`render.yaml`](file:///home/rasheed/Documents/jobpilot-ai/render.yaml) (`backend/Dockerfile`). Set `DATABASE_URL`, `SECRET_KEY`, `GEMINI_API_KEY`, `CLOUDINARY_*`, `ALLOWED_CORS_ORIGINS`, and job search API keys (`JSEARCH_RAPIDAPI_KEY`, `SERPAPI_API_KEY`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`).
- **Frontend (Vercel):** Configured via [`vercel.json`](file:///home/rasheed/Documents/jobpilot-ai/vercel.json). Set `VITE_API_URL` to your Render backend URL.

---

## 🧪 Testing & Verification

```bash
# Run full backend Pytest suite (uses isolated in-memory SQLite automatically)
.venv/bin/pytest backend/tests/ -v

# Run frontend production bundle check
npm run build --prefix frontend
```

Latest verified results:
- **Backend Pytest (`backend/tests/`):** `68 passed` across 19 test modules (`test_adapters.py`, `test_agent.py`, `test_applications.py`, `test_auth.py`, `test_auto_apply.py`, `test_celery.py`, `test_health.py`, `test_jobs.py`, `test_llm_provider.py`, `test_matching.py`, `test_meta.py`, `test_models.py`, `test_preferences.py`, `test_profile.py`, `test_profile_autofill.py`, `test_ranking_and_security.py`, `test_resumes.py`, `test_saas_validation.py`, `test_sources.py`).
- **Frontend Production Build (`vite build`):** `0 errors`.

---

## 📡 API Endpoints Overview (`/api/v1`)

| Category | Method | Endpoint | Description |
|---|---|---|---|
| **Health** | `GET` | `/api/v1/health` | Service, database, and LLM health check |
| **Authentication** | `POST` | `/api/v1/auth/register` | Create isolated SaaS candidate account + JWT |
| | `POST` | `/api/v1/auth/login` | Authenticate user and issue HS256 JWT |
| | `GET` | `/api/v1/auth/me` | Get authenticated user summary |
| **Taxonomy** | `GET` | `/api/v1/meta/options` | Dynamic roles, locations, skills, work modes, freshness |
| **Profile & CV** | `GET, PUT` | `/api/v1/profile` | Manage verified candidate profile |
| | `POST` | `/api/v1/resumes` (`/upload`) | Upload candidate CV (`.pdf`, `.docx`, `.txt`) |
| | `PUT` | `/api/v1/resumes/{id}/confirm` | Zero-Hallucination confirmation gate |
| **Preferences** | `GET, PUT` | `/api/v1/preferences` | Save roles, locations, work mode, experience, freshness |
| **Discovery** | `GET, PATCH` | `/api/v1/sources` | Inspect/toggle permitted job sources |
| | `GET` | `/api/v1/jobs` | Paginated jobs (`validated_only`, `min_score`, `sort_by`) |
| | `POST` | `/api/v1/jobs/sync` | Trigger live job ingestion across enabled sources |
| **Matching** | `GET` | `/api/v1/matches` | Paginated candidate match evaluations |
| | `POST` | `/api/v1/matches/evaluate` | Run 3-layer decision engine on active jobs |
| **Applications** | `POST` | `/api/v1/applications/mark-applied` | Track direct external application submission |
| | `POST` | `/api/v1/applications/prepare` | Generate tailored ATS CV & screening Q&As |
| | `POST` | `/api/v1/applications/{id}/submit` | Execute portal submission when permitted |
| **Agent Ops** | `GET` | `/api/v1/agent/dashboard` | Real-time KPI metrics & recent activity feed |
| | `POST` | `/api/v1/agent/run` | Execute full Discovery -> Match -> Prep cycle |
| | `POST` | `/api/v1/agent/runs/{id}/pause\|resume\|stop` | Lifecycle controls for agent runs |

---

## 📂 Project Structure

```text
jobpilot-ai/
├── backend/
│   ├── alembic/                   # Alembic database migrations
│   ├── app/
│   │   ├── adapters/
│   │   │   ├── automation/        # Playwright portal executor
│   │   │   └── sources/           # jsearch, serpapi_jobs, adzuna, remotive, remoteok, arbeitnow, live_aggregator
│   │   ├── api/v1/endpoints/      # FastAPI SaaS endpoints (auth, profile, resumes, preferences, jobs, matches, applications, agent, sources, meta)
│   │   ├── core/                  # Config (.env), Neon/SQLite DB engine, JWT security
│   │   ├── models/                # SQLAlchemy 2.0 ORM models & MasterLookup taxonomy
│   │   ├── schemas/               # Pydantic v2 request/response contracts
│   │   ├── services/              # matching_engine, cv_extractor, cv_tailor, lookup_service, storage_service, agent_service
│   │   └── workers/               # Celery app & scheduled tasks
│   ├── tests/                     # 19 Pytest modules (68 tests)
│   └── Dockerfile                 # Production container image for Render
├── frontend/
│   └── src/
│       ├── api/client.js          # Axios HTTP + JWT interceptor client
│       ├── hooks/                 # useJobPilotWorkspace.js, useToast.js
│       ├── components/
│       │   ├── agent/             # AgentSettingsTab (API-aligned search filters)
│       │   ├── applications/      # ApplicationsTab tracker
│       │   ├── auth/              # AuthPage login & registration
│       │   ├── dashboard/         # DashboardTab (KPIs & guided SaaS flow)
│       │   ├── jobs/              # JobsTab (validated listings + step audit badges)
│       │   ├── layout/            # Navbar sidebar, ErrorBoundary, Toast
│       │   ├── modals/            # ApplicationDetailModal
│       │   └── profile/           # ProfileTab (CV upload & fact confirmation)
│       └── App.jsx                # Clean SaaS layout & route shell
├── docs/                          # Authoritative specifications (MVP, ARCHITECTURE, DECISION_ENGINE, DATABASE, API_SPECIFICATION)
├── render.yaml                    # Render Blueprint for backend deployment
├── vercel.json                    # Vercel rewrite & build config for frontend
└── .env.example                   # Documented environment variable template
```

---

## ⚖️ Ethical Guidelines & Responsible Use

1. **Zero Fabrication:** Candidate skills, experience, education, and metrics are never fabricated or embellished.
2. **Real Jobs Only:** `mock_portal` is disabled by default; placeholder or internal localhost URLs are blocked from live feeds.
3. **Respect for Platform Boundaries:** Direct apply opens verified employer links for candidate submission; auto-apply halts cleanly on CAPTCHA/MFA (`MANUAL_ACTION_REQUIRED`) without attempting any bypass.
