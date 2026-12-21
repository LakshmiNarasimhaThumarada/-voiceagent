# System Architecture — Voice-Controlled AI Jobs Portal

> **Phase 0 Baseline (v1.0)** — Standalone voice-first jobs portal using **Next.js + TypeScript**, **FastAPI + LangGraph**, **PostgreSQL + SQLAlchemy + Alembic**, **Redis**, and **OpenAI Realtime API (GA WebRTC)**.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend (Next.js + TypeScript)"]
        SSR["SSR / SSG / ISR Pages (SEO, JSON-LD, Articles)"]
        UI["Interactive Portal UI + Dashboards"]
        VoiceUI["WebRTC Voice Client + Barge-In Handler"]
        CmdExec["Declarative UI Command Executor"]
    end

    OAI["OpenAI Realtime API (GA WebRTC + VAD)"]

    subgraph Backend["Backend (Python + FastAPI)"]
        REST["REST API (Public, Seeker, Admin, Auth, Voice)"]
        WS["WebSocket Gateway (/ws/sessions/{id})"]
        RBAC["Auth + RBAC + Rate Limiter"]
        LG["LangGraph Agent Orchestrator"]
        Tools["Role-Scoped Tool Registry"]
        Confirm["2-Step Admin Confirmation Engine"]
    end

    subgraph Data["Data & Coordination Layer"]
        PG["PostgreSQL (SQLAlchemy + Alembic + tsvector)"]
        Redis["Redis (Streams, PubSub, Cache, Gen Counters, Locks)"]
        Worker["Background Worker (Expiry, Reports, Sitemap, Analytics)"]
    end

    subgraph Obs["Monitoring"]
        OTel["OpenTelemetry"]
        LS["LangSmith"]
    end

    VoiceUI <-->|"Audio + Realtime Events (WebRTC)"| OAI
    UI -->|"HTTPS REST"| REST
    VoiceUI -->|"Mint Ephemeral ek_ Secret"| REST
    UI <-->|"UI Commands + Task Events (WebSocket)"| WS
    CmdExec --> UI
    WS --> CmdExec

    REST --> RBAC
    WS --> RBAC
    RBAC --> LG
    LG --> Tools
    Tools --> Confirm
    Tools --> PG
    Tools --> Redis
    LG <-->|"Checkpoints (AsyncPostgresSaver)"| PG
    Worker <--> Redis
    Worker <--> PG

    Backend -.-> OTel
    LG -.-> LS
    Worker -.-> OTel
```

---

## 2. Core Architectural Separation

| Plane | Transport | Responsibility |
| :--- | :--- | :--- |
| **Voice Plane** | `WebRTC` (`Next.js ↔ OpenAI Realtime GA`) | Low-latency full-duplex speech, automatic VAD barge-in & audio truncation. Backend mints short-lived `ek_...` secrets via `POST /v1/realtime/client_secrets` — `OPENAI_API_KEY` never reaches the browser. |
| **REST Data Plane** | `HTTPS JSON` (`Next.js ↔ FastAPI`) | SSR data fetching, search/filter queries, job CRUD, auth, saved jobs, articles, exam guides, analytics, confirmation endpoints. |
| **Control & UI-Command Plane** | `WebSocket` (`Next.js ↔ FastAPI`) | Pushes live declarative UI commands (`ui.navigate`, `ui.set_filters`, `ui.open_job`, `ui.compare_jobs`, `ui.request_confirmation`), task states, and async tool results. |
| **Agent & Tool Plane** | `LangGraph` inside FastAPI | Intent routing, multi-turn memory (`AsyncPostgresSaver`), RBAC-filtered tool execution, comparison/eligibility synthesis, confirmation state machine. |
| **Async Background Plane** | `Redis Streams` → Worker | Expiring jobs sweep, daily traffic rollups, weekly report generation, sitemap ping/cache refresh. **No Playwright/scraping in the request path.** |

---

## 3. Declarative UI-Command Execution Flow

```mermaid
sequenceDiagram
    actor User
    participant Next as Next.js Client
    participant OAI as OpenAI Realtime GA
    participant API as FastAPI + LangGraph
    participant PG as PostgreSQL

    User->>Next: "Show remote IT jobs above 5 LPA"
    Next->>OAI: WebRTC audio stream
    OAI-->>Next: Tool call (search_jobs) via RTCDataChannel
    Next->>API: POST /api/v1/sessions/{id}/tools/search_jobs
    API->>PG: Indexed SQL query (work_mode=remote, salary_min>=5, category=it-software)
    PG-->>API: Matching jobs + count
    API-->>Next: WS ui.navigate(/jobs/it-software) + ui.set_filters + ui.render_jobs
    API-->>Next: Tool result JSON (summary + top 5 jobs)
    Next->>OAI: conversation.item.create + response.create
    OAI-->>User: Spoken summary synced with screen
```

---

## 4. Interruption & Distributed Cancellation Model

Every voice turn and tool call carries monotonic fencing identifiers:

- `session_id` (UUIDv4): Isolates conversation, LangGraph `thread_id`, Redis keys, WS stream, and UI state.
- `turn_id` (UUIDv4): Groups utterance, tool invocations, and model reply.
- `task_id` (UUIDv4): Identifies an individual query/report task.
- `generation_id` (integer, Redis `gen:{session_id}`): Incremented on every new turn or barge-in.

**Drop Rule:** Any backend result or WebSocket event with `event.generation_id < active_generation_id` is discarded immediately so stale searches never overwrite newer UI filters or get spoken aloud.

---

## 5. Admin Two-Step Confirmation Flow

```mermaid
sequenceDiagram
    actor Admin
    participant Next as Next.js Admin UI
    participant API as FastAPI + LangGraph
    participant PG as PostgreSQL

    Admin->>Next: "Update deadline of job 42 to Jan 15"
    Next->>API: Tool call (request_update_job_deadline)
    API->>PG: INSERT pending_confirmations (status=pending, before_json, after_json, expires_at)
    API-->>Next: WS ui.request_confirmation(confirmation_id, diff)
    API-->>Next: Voice summary asking Admin to confirm
    Admin->>Next: "Yes, confirm" (or clicks Approve)
    Next->>API: POST /api/v1/admin/confirmations/{id}/approve
    API->>PG: Atomic update job + confirmation=approved + audit_logs insert
    API-->>Next: WS ui.toast("Deadline updated") + refreshed row
```

**Hard guardrail:** Mutating admin tools **cannot** commit directly to domain tables. They only write to `pending_confirmations` (10-minute TTL); execution requires a separate RBAC-verified approval call bound to the same `admin_user_id` and `confirmation_id`.

---

## 6. Target Monorepo Structure

```text
VoicePilot/
├── frontend/                     # Next.js (App Router) + TypeScript
│   ├── src/
│   │   ├── app/                  # SSR/SSG/ISR routes (all 19 pages + sitemap.ts + robots.ts)
│   │   ├── components/           # Reusable UI cards, filters, compare tray, voice orb, confirm modal
│   │   ├── voice/                # OpenAI Realtime WebRTC client, VAD/barge-in, audio intro cache
│   │   ├── commands/             # Declarative UI-command dispatcher (ui.*)
│   │   ├── hooks/                # Session, WS, auth, filter sync hooks
│   │   ├── lib/                  # API client, SEO/JSON-LD helpers, schemas
│   │   └── types/                # Shared TS types matching OpenAPI
│   └── package.json
├── backend/                      # Python + FastAPI + SQLAlchemy + Alembic + LangGraph
│   ├── app/
│   │   ├── api/                  # REST routers: public, auth, seeker, admin, voice, health
│   │   ├── ws/                   # WebSocket gateway + Redis PubSub bridge
│   │   ├── auth/                 # Password hashing, JWT/cookie sessions, RBAC guards
│   │   ├── core/                 # Settings, logging, OpenTelemetry, security helpers
│   │   ├── db/                   # SQLAlchemy models, async session, repositories
│   │   ├── services/             # Shared business logic (used by REST & voice tools)
│   │   ├── agents/               # LangGraph graphs, prompts, role-aware tool routing
│   │   ├── tools/                # Typed public, seeker, and admin tools
│   │   ├── confirmations/        # Pending admin action preview + atomic executor
│   │   └── main.py
│   ├── alembic/                  # Database migrations
│   ├── worker/                   # Background Redis Streams worker (expiry, reports, rollups)
│   └── tests/                    # Pytest unit, integration, RBAC, concurrency tests
├── infra/
│   ├── docker-compose.yml        # PostgreSQL, Redis, backend, worker, frontend
│   └── postgres/                 # Init scripts (extensions: pg_trgm, uuid-ossp)
├── tests/
│   ├── e2e/                      # Playwright UI/accessibility/voice smoke tests
│   └── load/                     # k6 API/WS concurrency tests
├── docs/
│   ├── prd.md
│   ├── architecture.md
│   ├── database-schema.md
│   ├── api-contracts.md
│   ├── roadmap.md
│   └── testing-strategy.md
└── README.md
```

---

## 7. Security, SEO & Monetization Foundations

- **Secrets:** `.env` only in backend/worker; `NEXT_PUBLIC_*` variables contain **zero** API keys or private tokens.
- **Database safety:** SQLAlchemy parameterized queries, least-privilege DB role, Alembic migrations checked into Git.
- **SEO & AdSense foundations:** SSR/ISR HTML, `sitemap.ts` generated dynamically from published jobs/articles/exams, `JobPosting` JSON-LD on detail pages, strict `draft -> pending -> published -> expired` workflow so empty/expired/thin pages never index or serve ads.
- **Observability:** OpenTelemetry traces propagate `request_id`, `session_id`, `turn_id`, `task_id`; LangSmith captures LangGraph tool execution metadata (with PII/audio scrubbing).
