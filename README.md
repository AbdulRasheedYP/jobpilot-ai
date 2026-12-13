# JobPilot AI

[![Python](https://img.shields.io/badge/Python-3.11%20%7C%203.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://neon.tech/)
[![Tests](https://img.shields.io/badge/Pytest-73%2F73%20Passed-10B981)](#testing)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B)](https://opensource.org/licenses/MIT)

**Multi-tenant SaaS platform for real-time job discovery, deterministic 3-layer eligibility validation, and CV-grounded application tracking — built with zero mock data and zero AI hallucination.**

---

## Why JobPilot AI?

Job seekers waste hours sifting through expired listings, mismatched seniority roles, and noisy aggregators, while generic LLM wrappers frequently fabricate candidate skills. JobPilot AI solves both problems with strict architectural guarantees:

- **Zero Hallucination:** LLMs parse uploaded CVs (`.pdf`, `.docx`, `.txt`) into structured facts, which candidates must explicitly review and confirm before scoring or resume tailoring.
- **Zero Mock Data in Production:** Every discovered job passes strict URL validation (`is_valid_external_job_url`) across real/official feeds (`JSearch`, `SerpApi Google Jobs`, `Adzuna`, `Remotive`, `RemoteOK`, `Arbeitnow`, `JobSpy`).
- **Deterministic Validation Over Prompt Guesswork:** Eligibility gates and scoring (`0–100%`) execute in deterministic Python rather than opaque LLM scores.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + Vite SPA<br/>(Vercel)"] -->|HTTPS REST + JWT| API["FastAPI Backend<br/>(Render Docker)"]
    API -->|SQLAlchemy 2.0 + Alembic| DB[("Neon PostgreSQL")]
    API -->|Raw CV Upload| Storage[("Cloudinary Storage")]
    API -->|Adapter Strategy| Feeds["Live Job APIs<br/>JSearch • SerpApi • Adzuna • Remotive"]
    Feeds -->|Normalized Jobs| Gate["3-Layer Validation Engine<br/>URL + Criteria → Profile → CV Score"]
    Gate -->|Validated Matches| UI
```

---

## Key Engineering Highlights

1. **3-Layer Deterministic Validation Pipeline ([matching_engine.py](file:///home/rasheed/Documents/jobpilot-ai/backend/app/services/matching_engine.py)):**
   - **Gate 1 — Search Criteria & Link Integrity:** Filters out non-official/placeholder links, stale postings (`1`/`3`/`7`/`30` days), excluded companies, and off-target roles or locations.
   - **Gate 2 — Profile Eligibility:** Checks seniority tier (`fresher`, `junior`, `mid`, `senior`) and work authorization / sponsorship rules.
   - **Gate 3 — Weighted CV Alignment (`0–100%`):** Scores verified overlap across **Skills (`40%`)**, **Role Alignment (`25%`)**, **Experience Fit (`15%`)**, **Location/Mode (`10%`)**, and **Education (`10%`)**.
2. **Extensible Job Source Adapter Pattern ([adapters/sources/](file:///home/rasheed/Documents/jobpilot-ai/backend/app/adapters/sources)):**
   - Shared `JobSourceAdapter` interface with dynamic ISO country routing (`resolve_country_code`) and canonical URL deduplication.
   - UI search controls (`Work Mode`, `Experience Level`, `Date Posted`) map **1:1** to real API query parameters — eliminating unsearchable/misleading filters.
3. **Multi-Tenant SaaS Security & Observability ([main.py](file:///home/rasheed/Documents/jobpilot-ai/backend/app/main.py)):**
   - HS256 JWT authentication + Bcrypt hashing (`user_profile_id` isolation across profiles, resumes, preferences, matches, and applications).
   - CSRF origin checks, security response headers, structured error handling, and `X-Request-ID` / `X-Process-Time-Ms` request tracing.
4. **Modular React + Hook Architecture ([frontend/src/](file:///home/rasheed/Documents/jobpilot-ai/frontend/src)):**
   - Workspace state and API orchestration isolated in custom hooks (`useJobPilotWorkspace`, `useToast`) with lean, feature-grouped UI components.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18 (JavaScript), Vite, Tailwind CSS, Axios, Lucide Icons (Vercel) |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic (Render Docker) |
| **Database & Storage** | Neon Serverless PostgreSQL (`JSONB`, UUIDs), Cloudinary Raw Storage |
| **Job Feeds & AI** | JSearch (RapidAPI), SerpApi Google Jobs, Adzuna, Remotive, RemoteOK, Arbeitnow, JobSpy; Gemini / Groq / Ollama |
| **Testing & CI** | Pytest, HTTPX AsyncClient, Vite Production Build, GitHub Actions |

---

## Project Structure

```text
jobpilot-ai/
├── backend/
│   ├── alembic/                  # Versioned DB migrations (0001, 0002)
│   ├── app/
│   │   ├── adapters/sources/     # Pluggable live & paid job API adapters
│   │   ├── api/v1/endpoints/     # Multi-tenant FastAPI routers
│   │   ├── core/                 # Settings, DB engine (+ resilient fallback), JWT security
│   │   ├── models/               # SQLAlchemy 2.0 ORM models & taxonomy lookup
│   │   ├── schemas/              # Pydantic v2 contracts
│   │   ├── services/             # Validation engine, CV parser, storage, agent runner
│   │   └── workers/              # Celery async worker setup
│   ├── tests/                    # Automated test suite (73 tests across 19 modules)
│   └── Dockerfile
├── frontend/
│   └── src/
│       ├── api/                  # Centralized HTTP client & auth interceptor
│       ├── hooks/                # Custom React hooks (workspace & toast state)
│       └── components/           # Feature modules (auth, dashboard, profile, agent, jobs, applications)
├── docs/                         # Concise architecture, DB, API & decision specs
├── docker-compose.yml            # Local PostgreSQL & Redis containers
├── render.yaml                   # Render backend deployment blueprint
├── vercel.json                   # Vercel frontend SPA configuration
└── .env.example                  # Environment configuration template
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

---

## Testing

```bash
# Backend test suite (isolated in-memory SQLite via conftest.py)
.venv/bin/pytest backend/tests/ -v

# Frontend production bundle check
npm run build --prefix frontend
```

Verified status: **`73 passed`** (Backend Pytest) | **`0 errors`** (Vite Production Build).

---

## Architecture & API Docs

- [System Architecture](file:///home/rasheed/Documents/jobpilot-ai/docs/ARCHITECTURE.md)
- [Decision Engine Spec](file:///home/rasheed/Documents/jobpilot-ai/docs/DECISION_ENGINE.md)
- [Database Schema](file:///home/rasheed/Documents/jobpilot-ai/docs/DATABASE.md)
- [API Specification](file:///home/rasheed/Documents/jobpilot-ai/docs/API_SPECIFICATION.md)
- [Product Scope (MVP)](file:///home/rasheed/Documents/jobpilot-ai/docs/MVP.md)
