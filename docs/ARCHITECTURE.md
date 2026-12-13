# JobPilot AI --- System Architecture & Design

**Version:** 2.0 (SaaS Cloud Architecture)  
**Status:** Active  
**Related Documents:** [MVP.md](file:///home/rasheed/Documents/jobpilot-ai/docs/MVP.md), [AGENT_WORKFLOW.md](file:///home/rasheed/Documents/jobpilot-ai/docs/AGENT_WORKFLOW.md), [DECISION_ENGINE.md](file:///home/rasheed/Documents/jobpilot-ai/docs/DECISION_ENGINE.md), [DATABASE.md](file:///home/rasheed/Documents/jobpilot-ai/docs/DATABASE.md), [API_SPECIFICATION.md](file:///home/rasheed/Documents/jobpilot-ai/docs/API_SPECIFICATION.md)

---

## 1. Architecture Overview

JobPilot AI is architected as a **multi-tenant modular monolith SaaS** with clean separation between the React sidebar UI, FastAPI REST layer, deterministic 3-layer validation engine, real job API adapters, and cloud persistence.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                React + JavaScript SPA (Vercel / Vite)                   │
│  [Auth]  [Dashboard]  [Profile & CV]  [Search Settings]  [Jobs]  [Apps] │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ HTTPS REST API (JSON + Bearer JWT)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  FastAPI Backend Server (Render Docker)                 │
│  ┌───────────────────────┐  ┌────────────────────────────────────────┐  │
│  │   API Routers (/v1)   │  │    Pydantic v2 Request/Response Schemas│  │
│  │  (/auth, /profile,    │  └──────────────────┬─────────────────────┘  │
│  │   /resumes, /jobs,    │                     │ Validates              │
│  │   /preferences, /meta,│  ┌──────────────────▼─────────────────────┐  │
│  │   /matches, /agent)   │  │   Deterministic Python Services        │  │
│  └───────────┬───────────┘  │  - CV Extractor & Fact Validator       │  │
│              │              │  - Canonical URL Check & Deduplication │  │
│              ▼              │  - 3-Layer Matching Engine             │  │
│  ┌───────────────────────┐  │  - Lookup Taxonomy & Storage Service   │  │
│  │ Agent Cycle Runner    │  └──────────────────┬─────────────────────┘  │
│  │ (Sync -> Eval -> Prep)│                     │                        │
│  └───────────┬───────────┘                     ▼                        │
│              │              ┌────────────────────────────────────────┐  │
│  ┌───────────▼───────────┐  │ Real Job Source & Automation Adapters  │  │
│  │ LLM Provider Layer    │  │  - JSearch (RapidAPI), SerpApi, Adzuna │  │
│  │ (Gemini/Groq/Ollama)  │  │  - Remotive, RemoteOK, Arbeitnow,      │  │
│  │                       │  │    JobSpy (live_aggregator)            │  │
│  └───────────────────────┘  │  - PortalAdapter (Playwright)          │  │
│                             └────────────────────────────────────────┘  │
└──────────────────────────┬───────────────────────────┬──────────────────┘
                           │ SQLAlchemy 2.0 ORM        │ Raw Asset Upload
                           ▼                           ▼
┌────────────────────────────────────┐   ┌────────────────────────────────┐
│ Neon Serverless PostgreSQL         │   │ Cloudinary Raw CV Storage      │
│ (Profiles, Resumes, Jobs, Matches, │   │ (+ Local ./storage fallback)   │
│  Applications, Lookups, Audit Logs)│   └────────────────────────────────┘
└────────────────────────────────────┘
```

---

## 2. Directory Structure

```text
jobpilot-ai/
├── README.md
├── .gitignore
├── .env.example
├── render.yaml                     # Render Docker Blueprint
├── vercel.json                     # Vercel SPA rewrite & build config
├── Dockerfile                      # Root container image
├── docker-compose.yml              # Local PostgreSQL & Redis stack
├── docs/                           # Architecture, API, DB & Decision specs
│
├── backend/                        # FastAPI Backend & Agent Service
│   ├── alembic/                    # Database migrations
│   ├── alembic.ini
│   ├── Dockerfile                  # Backend production Docker image
│   ├── requirements.txt            # Python dependencies
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint & lifespan seeding
│   │   ├── api/
│   │   │   ├── deps.py             # get_db & multi-user JWT get_current_user
│   │   │   └── v1/endpoints/       # agent, applications, auth, jobs, matches, meta, mock_portal, preferences, profile, resumes, sources
│   │   ├── core/
│   │   │   ├── config.py           # Pydantic BaseSettings (.env vars)
│   │   │   ├── database.py         # Neon PostgreSQL + resilient SQLite fallback (connect_timeout=15)
│   │   │   └── security.py         # Passlib/Bcrypt hashing & HS256 JWT
│   │   ├── models/                 # SQLAlchemy 2.0 ORM models (UserProfile, JobPreference, Resume, JobSource, Job, JobMatch, Application, AgentRun, MasterLookup)
│   │   ├── schemas/                # Pydantic v2 schemas
│   │   ├── services/               # agent_service, matching_engine, job_service, lookup_service, storage_service, cv_extractor, cv_tailor, answer_engine, llm_provider
│   │   ├── adapters/
│   │   │   ├── automation/         # portal_adapter.py
│   │   │   └── sources/            # base.py, jsearch.py, serpapi_jobs.py, adzuna.py, remotive.py, remoteok.py, arbeitnow.py, live_aggregator.py, mock_portal.py
│   │   └── workers/                # Celery app & tasks
│   └── tests/                      # 19 pytest modules (68 tests)
│
└── frontend/                       # React 18 + JavaScript + Vite + Tailwind CSS
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx                 # Clean SaaS shell
        ├── api/client.js           # Axios client with Bearer JWT interceptor
        ├── hooks/                  # useJobPilotWorkspace.js, useToast.js
        └── components/
            ├── agent/AgentSettingsTab.jsx
            ├── applications/ApplicationsTab.jsx
            ├── auth/AuthPage.jsx
            ├── dashboard/DashboardTab.jsx
            ├── jobs/JobsTab.jsx
            ├── layout/             # Navbar.jsx (responsive sidebar), ErrorBoundary.jsx, Toast.jsx
            ├── modals/ApplicationDetailModal.jsx
            └── profile/ProfileTab.jsx
```

---

## 3. Technology Stack Breakdown

| Layer | Technology | Primary Role |
| :--- | :--- | :--- |
| **Frontend** | React 18 (JavaScript) + Vite + Tailwind CSS | Responsive SaaS left-sidebar SPA hosted on Vercel |
| **Backend API** | FastAPI + Pydantic v2 | Multi-tenant REST API with strict request validation |
| **Security / Auth** | JWT (HS256) + Passlib (Bcrypt) | Multi-user signup/login isolating candidate data by `user_profile_id` |
| **Database & ORM** | Neon Serverless PostgreSQL + SQLAlchemy 2.0 | Transactional persistence, `JSONB`, UUIDs, and automatic local SQLite fallback |
| **File Storage** | Cloudinary (Raw) + Local Fallback | Persistent storage for candidate PDF/DOCX/TXT resumes |
| **Job Search APIs** | JSearch (RapidAPI), SerpApi Google Jobs, Adzuna, Remotive, RemoteOK, Arbeitnow, JobSpy | Real multi-country job discovery aligned with UI search criteria |
| **LLM Provider Layer** | Google Gemini / Groq / OpenAI / Ollama | Pluggable CV parsing, ATS tailoring, and Q&A drafting |
| **Migrations** | Alembic | Reproducible database schema versioning |
| **Background Tasks** | Celery + Redis | Optional asynchronous worker scheduling |

---

## 4. Cloud Production Deployment Architecture

JobPilot AI runs cleanly on managed cloud tiers:

1. **Frontend (Vercel):** Built via `npm run build --prefix frontend` with SPA rewrites (`vercel.json`), communicating with Render via `VITE_API_URL`.
2. **Backend (Render Docker):** Built from `backend/Dockerfile` via `render.yaml`, exposing `/api/v1/health` (monitored every 5 minutes by UptimeRobot to prevent free-tier cold sleep).
3. **Database (Neon Serverless PostgreSQL):** Managed Postgres with SSL (`sslmode=require`), JSONB indexing, and automatic startup seeding of default `job_sources` and `master_lookups`.
4. **Asset Storage (Cloudinary):** Stores uploaded CVs reliably across ephemeral container restarts (`STORAGE_BACKEND=cloudinary`).
