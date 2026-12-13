# JobPilot AI --- System Architecture & Design

**Version:** 3.0 (SaaS Production Architecture)  
**Status:** Active  
**Related Documents:** [MVP.md](file:///home/rasheed/Documents/jobpilot-ai/docs/MVP.md), [DECISION_ENGINE.md](file:///home/rasheed/Documents/jobpilot-ai/docs/DECISION_ENGINE.md), [DATABASE.md](file:///home/rasheed/Documents/jobpilot-ai/docs/DATABASE.md), [API_SPECIFICATION.md](file:///home/rasheed/Documents/jobpilot-ai/docs/API_SPECIFICATION.md)

---

## 1. Architectural Pattern

JobPilot AI is built as a **multi-tenant modular monolith**. Core business logic, data validation, and external integrations live behind explicit service and adapter boundaries so individual layers can be tested, swapped, or scaled independently.

```mermaid
flowchart TB
    Client["React 18 SPA (Vercel)<br/>Hooks + Feature Components"]
    Gateway["FastAPI Gateway (Render Docker)<br/>Auth • CSRF • Tracing • Pydantic v2"]
    Services["Domain Services<br/>Matching Engine • CV Extractor • Agent Runner"]
    Adapters["Adapter Layer<br/>JSearch • SerpApi • Adzuna • Remotive • RemoteOK • Arbeitnow"]
    Data[("Neon PostgreSQL<br/>(SQLAlchemy + Alembic)")]
    Cloud[("Cloudinary Storage<br/>(Raw CV Files)")]

    Client -->|"HTTPS JSON + Bearer JWT"| Gateway
    Gateway --> Services
    Services --> Adapters
    Services --> Data
    Services --> Cloud
```

---

## 2. Layer Responsibilities

| Layer | Location | Responsibility |
|---|---|---|
| **Presentation (SPA)** | `frontend/src/components/`, `frontend/src/hooks/` | State orchestration via `useJobPilotWorkspace`, API client interceptor (`client.js`), and modular feature tabs (`dashboard`, `profile`, `agent`, `jobs`, `applications`). |
| **API & Security Boundary** | `backend/app/api/v1/endpoints/`, `backend/app/main.py` | Request schema validation (Pydantic v2), HS256 JWT user resolution (`get_current_user`), CSRF origin verification, structured error handling, and `X-Request-ID` / `X-Process-Time-Ms` headers. |
| **Domain Services** | `backend/app/services/` | Deterministic 3-layer job validation (`matching_engine.py`), CV fact extraction & confirmation (`cv_extractor.py`), ATS tailoring (`cv_tailor.py`), dynamic taxonomy (`lookup_service.py`), and cloud/local asset storage (`storage_service.py`). |
| **External Adapters** | `backend/app/adapters/sources/` | Uniform `JobSourceAdapter` contract converting heterogeneous real/paid job API payloads into normalized `NormalizedJob` objects with strict `is_valid_external_job_url` enforcement. |
| **Persistence** | `backend/app/models/`, `backend/alembic/` | Relational + `JSONB` multi-tenant storage on Neon PostgreSQL (`user_profile_id` row scoping), versioned Alembic migrations (`0001`, `0002`), and automatic SQLite fallback for local/offline tests. |

---

## 3. Core Design Decisions

1. **Deterministic Matching vs. LLM Scoring:** LLMs extract unstructured CV text and draft phrasing, while deterministic Python rules compute eligibility and match percentages (`40/25/15/10/10`) for reproducibility and zero score drift.
2. **UI-to-API Filter Parity:** Search controls (`role`, `location`, `work_mode`, `experience_level`, `posted_within_days`) are strictly restricted to parameters supported by live job APIs so users never configure silent no-op filters.
3. **Stateless Cloud Persistence:** Uploading CVs to Cloudinary and storing state in Neon PostgreSQL ensures zero data loss across ephemeral Render container restarts.

---

## 4. Production Deployment Topology

- **Frontend:** Hosted on **Vercel** (`vercel.json`), communicating over HTTPS with `VITE_API_URL`.
- **Backend:** Containerized **FastAPI + Uvicorn** on **Render** (`render.yaml`, `backend/Dockerfile`), monitored on `/api/v1/health` (verifying API + DB readiness).
- **Database:** **Neon Serverless PostgreSQL** (`sslmode=require`, `connect_timeout=15` for cold-start resilience).
- **Storage:** **Cloudinary** (`STORAGE_BACKEND=cloudinary`) with transparent local filesystem fallback in development.
