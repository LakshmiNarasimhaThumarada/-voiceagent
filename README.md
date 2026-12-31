# VoicePilot AI Jobs Portal

A **voice-first, standalone AI Jobs Portal** where users can discover verified government and private jobs, filter by salary/location/deadline, compare roles, read original career articles & exam guides, and **apply directly using natural voice commands** — while full click-and-type workflows remain available everywhere.

Built with **Next.js 15 + TypeScript + Tailwind CSS**, **FastAPI + LangGraph**, **PostgreSQL 16 + SQLAlchemy 2.x + Alembic**, **Redis 7**, and a **dual voice engine** (`Free: 16 kHz WAV + Groq Whisper / Gemini + edge-tts neural MP3`, plus **optional OpenAI Realtime GA WebRTC**).

---

## Key Features

- **iPhone Siri-Style Animated Voice Assistant (`VoiceDock`)** — Glowing fluid orb with live reactive microphone wave bars, dark frosted glass floating sheet, Apple Intelligence-style edge halo, and instant tap-to-speak / tap-to-send controls.
- **Login-Gated Voice & Personalized Greetings** — Guests must sign in before talking to VoicePilot or viewing full job details. Once signed in, VoicePilot **greets and addresses users by their first name out loud**.
- **Full Hands-Free Voice Operations** — Search, filter, open sections (*"Open government job section"*), inspect job details, compare up to 3 jobs, **prepare & confirm in-portal job applications entirely by voice**, check application status, and read career articles / exam guides.
- **Complete 19-Page Portal + Separate Admin Portal** — Public discovery pages, 7 category routes, SSR job details (`JobPosting` JSON-LD), career articles, exam guides, trust/policy pages, job seeker dashboard, and a **hidden, RBAC-protected `/admin/login` console** (no Admin button in the public navbar or footer).
- **2-Step Confirmation Safety** — Neither admin mutations (deadline updates, publish, archive) nor in-portal job applications ever commit silently; explicit confirmation is required first and recorded in immutable `audit_logs`.
- **Distributed Barge-In Fencing** — `session_id`, `turn_id`, `task_id`, and Redis monotonic `generation_id` ensure interrupted turns never overwrite newer searches.
- **SEO & AdSense Foundations** — Next.js SSR/SSG, dynamic `sitemap.xml` (published records only), `robots.txt`, canonical/OpenGraph/Twitter meta tags, `WebSite` + `JobPosting` JSON-LD, custom `404`, and honest *"Not disclosed"* salary display (never fabricated).
- **Production-Ready Deployment & CI** — Multi-stage production Dockerfile, internal-only PostgreSQL/Redis Compose stack, Caddy automatic HTTPS, GitHub Actions CI, k6 load script, and smoke tests.

---

## End-to-End Architecture & Voice Pipeline

### 1. System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (Next.js 15 + TypeScript + Tailwind)"]
        Pages["19 SSR/SSG Portal Pages + SEO + JSON-LD"]
        AuthCtx["Shared AuthProvider (Single /auth/me Fetch)"]
        Siri["VoiceDock (Siri Orb + 16kHz WAV Recorder + Audio Player)"]
        Dispatch["Declarative UI-Command Dispatcher (ui.*)"]
    end

    subgraph VoiceAI["Voice & LLM Providers (Backend-Only Keys)"]
        Groq["Groq (Whisper STT + gpt-oss-20b LLM)"]
        Gemini["Google Gemini (3.5-flash-lite Backup STT + LLM)"]
        EdgeTTS["edge-tts Neural Speech (en-IN-NeerjaNeural MP3)"]
        OAI["OpenAI Realtime GA WebRTC (Optional Paid)"]
    end

    subgraph Backend["Backend (Python 3.12 + FastAPI)"]
        REST["REST API (Public, Auth, Seeker, Applications, Admin, Voice)"]
        WS["WebSocket Gateway (/ws/sessions/{id})"]
        Router["Fast-Path (<2ms) -> Groq -> Gemini -> Rule Fallback"]
        LG["LangGraph Harness (Fence -> RBAC -> Execute -> Fence)"]
        Confirm["2-Step Confirmation & Audit Engine"]
    end

    subgraph Data["Data & Background Layer"]
        PG["PostgreSQL 16 (TSVECTOR + pg_trgm + 16 Tables)"]
        Redis["Redis 7 (Cache, Gen Fence, Cancel Flags, PubSub, Streams)"]
        Worker["Redis Streams Worker (Expiry, Rollups, Weekly Reports)"]
    end

    Pages --> AuthCtx
    Siri -->|"16kHz Mono WAV / Text"| REST
    Siri <-->|"UI Commands + Barge-In (WS)"| WS
    Siri <-.->|"Optional Direct Audio (ek_... WebRTC)"| OAI
    WS --> Dispatch
    Dispatch --> Pages

    REST --> Router
    Router --> Groq
    Router -.->|"Fallback"| Gemini
    REST --> EdgeTTS
    REST --> LG
    LG --> Confirm
    LG --> PG
    LG --> Redis
    WS <--> Redis
    Worker <--> Redis
    Worker <--> PG
```

### 2. Spoken Command → Website Action Pipeline

```mermaid
sequenceDiagram
    actor User
    participant Orb as Siri VoiceDock (Browser)
    participant API as FastAPI Backend
    participant AI as Fast-Path / Groq / Gemini
    participant LG as LangGraph Safety Harness
    participant DB as PostgreSQL + Redis
    participant TTS as edge-tts Streaming MP3

    User->>Orb: Tap orb & speak "Find Java jobs for freshers"
    Orb->>Orb: Record pure 16kHz mono PCM WAV + live volume wave
    Orb->>API: POST /api/v1/voice/sessions/{id}/audio-utterance
    API->>AI: Transcribe (Groq Whisper -> Gemini fallback)
    API->>AI: Route intent (Fast-path <2ms -> Groq -> Gemini, temp=0)
    AI-->>API: tool_name="search_jobs", args={q:"Java", freshers_only:true}
    API->>DB: Save user turn in voice_messages
    API->>LG: Invoke StateGraph (check_fence -> authorize -> execute -> check_fence)
    LG->>DB: Indexed FTS/structured SQL query (published only)
    DB-->>LG: Matching jobs + total count
    LG-->>API: Spoken reply + declarative ui.* commands (navigate, set_filters, render_jobs)
    API->>DB: Save assistant turn + publish events to Redis Pub/Sub
    API-->>Orb: JSON response + ui_commands
    Orb->>Orb: router.push("/jobs?q=Java&freshers=1") + show captions
    Orb->>TTS: POST /api/v1/voice/tts (streaming MP3, rate=+10%)
    TTS-->>Orb: Play natural Indian English neural AI voice
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Uvicorn |
| **Database** | PostgreSQL 16 (`pgcrypto`, `pg_trgm`, weighted `TSVECTOR` trigger), SQLAlchemy 2.x (async), Alembic |
| **Cache & Coordination** | Redis 7 (60s query cache, `gen:{id}` barge-in fence, cancel flags, Pub/Sub, Streams, rate limits) |
| **Agent Orchestration** | LangGraph (`StateGraph` safety harness with pre/post fencing & RBAC node) |
| **Free Voice Stack (\$0)** | Pure Web Audio 16 kHz WAV → **Groq Whisper** (`whisper-large-v3-turbo`) → **Groq LLM** (`openai/gpt-oss-20b`, `temp=0`) → **Gemini** (`gemini-3.5-flash-lite` backup) → **`edge-tts`** (`en-IN-NeerjaNeural` streaming MP3) |
| **Optional Realtime Voice** | OpenAI Realtime API (GA WebRTC, backend-minted `ek_...` ephemeral secret — master key never reaches browser) |
| **Auth & Security** | Argon2id password hashing, HS256 JWT in `HttpOnly` cookies, server-side RBAC, OWASP headers, `https://` URL checks |
| **Monitoring & Testing** | Structured redacted JSON logs (`X-Request-ID`), optional OpenTelemetry & LangSmith hooks, Pytest + HTTPX, k6, GitHub Actions CI |
| **Deployment** | Docker Compose (dev, fast-local, prod), multi-stage Next.js image, Caddy 2 automatic HTTPS |

---

## Portal Pages & Access Control

| Area | Routes | Access |
| :--- | :--- | :--- |
| **Public Discovery** | `/`, `/jobs`, `/jobs/government`, `/jobs/private`, `/jobs/it-software`, `/jobs/banking`, `/jobs/healthcare`, `/jobs/engineering`, `/jobs/internships` | Public |
| **Job Details & In-Portal Apply** | `/jobs/[slug]` (`#apply` form + official external link) | **Login required** (`401` on API for guests) |
| **Voice Assistant (`VoiceDock`)** | Floating bottom-center Siri orb on every page | **Login required** (greets by name once signed in) |
| **Original Content** | `/articles`, `/articles/[slug]`, `/exams`, `/exams/[slug]` | Public |
| **Trust & Policies** | `/about`, `/contact`, `/privacy-policy`, `/terms` | Public |
| **Auth & Seeker Hub** | `/login`, `/register`, `/dashboard` | Seeker / Admin |
| **Admin Portal (Hidden)** | `/admin/login`, `/admin` *(removed from public navbar & footer)* | **Admin only** (`403` for seekers, `401` for guests) |

---

## Voice Commands You Can Speak (or Type)

### Job Seeker Commands
- *"Hi"* / *"Hello, who are you and what can you do?"* — Warm conversational reply using your name
- *"Find Java developer jobs for freshers"*
- *"Work from home jobs in Hyderabad"* / *"Remote jobs in Hyderabad"*
- *"Filter jobs with salaries above 5 LPA"*
- *"Government jobs closing this week"*
- *"Open government job section"* *(also works for private, IT, banking, healthcare, engineering, internships, articles, exams, about, contact, dashboard)*
- *"Explain the first job"* / *"Compare the first two jobs"*
- *"Apply to the first job"* → *"My phone number is 9876543210"* → *"Add cover note I know Java and SQL"* → **`"Confirm apply"`** *(or `"Cancel application"`)*
- *"Show my applications"* / *"Check application status"*
- *"Open external application link"* *(surfaces verified `https://` official URL)*

### Admin Commands *(authenticated `role="admin"` only)*
- *"Show all pending job posts"*
- *"Find jobs expiring tomorrow"*
- *"Show website traffic statistics"*
- *"Generate a weekly report"*
- Propose deadline update / publish / archive → **creates a 10-minute 2-step confirmation card** (never commits silently!)

---

## Temperature, Harness & Where Data Lives

### LLM Temperature
- All free-tier intent & transcription calls in `backend/app/voice/free_agent.py` use **`temperature: 0`** and **`max_tokens: 180`** for fast, deterministic JSON tool selection (prevents invented jobs, fake salaries, or random tool calls).

### Agent & Safety Harnesses
1. **LangGraph Runtime Harness** (`backend/app/agents/visitor_graph.py`): `check_fence_before` → `authorize` (RBAC) → `execute` → `check_fence_after`.
2. **2-Step Confirmation Harness** (`backend/app/confirmations/service.py` & `pending_application`): Protects admin edits and voice job applications from accidental or unapproved commits.
3. **Automated Test & Load Harness**: 15 Pytest tests (`backend/tests/`), `tests/smoke/prod_smoke.py`, `tests/load/voicepilot_load.js` (k6), and `.github/workflows/ci.yml`.

### Conversation & Application Storage
- **`voice_sessions`** (PostgreSQL): User ID, role snapshot, `current_generation_id`, last filters, last shown jobs, pending voice application draft.
- **`voice_messages`** (PostgreSQL): Every `user`, `assistant`, and `tool` turn with `tool_meta` (`tool_name`, `arguments`, `provider`).
- **`job_applications`** (PostgreSQL): Confirmed in-portal applications with unique `(user_id, job_id)` constraint.
- **Raw microphone audio (`.wav`)**: **Never stored on disk or in PostgreSQL** — processed in memory and immediately discarded.
- **Redis**: Ephemeral query cache, `gen:{id}` fences, cancellation flags, rate-limit counters, and Pub/Sub events.

---

## Project Structure

```text
Voice/
├── frontend/                  # Next.js 15 + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── app/               # 19 routes + /admin/login + sitemap.ts + robots.ts + not-found.tsx
│   │   ├── components/        # AuthProvider, SiteHeader, SiteFooter, VoiceDock (Siri), JobsExplorer, ApplyForm, Dashboards
│   │   ├── commands/          # Declarative ui.* command dispatcher + route/URL allowlists
│   │   ├── voice/             # Pure 16kHz PCM WAV recorder, WebSocket/WebRTC/TTS client
│   │   ├── lib/               # API helpers, formatting, fixtures, server portal helpers
│   │   └── types/             # Shared TypeScript interfaces
│   ├── Dockerfile             # Dev image
│   └── Dockerfile.prod        # Multi-stage non-root production image
├── backend/                   # Python 3.12 + FastAPI + SQLAlchemy + Alembic + LangGraph
│   ├── app/
│   │   ├── api/               # health, public, auth, seeker, admin, voice, applications
│   │   ├── agents/            # LangGraph StateGraph harness
│   │   ├── auth/              # Argon2id hashing, HS256 JWT HttpOnly cookies, RBAC deps
│   │   ├── confirmations/     # 2-step admin confirmation & immutable audit logging
│   │   ├── core/              # Settings, Redis pool, OWASP security headers
│   │   ├── db/                # SQLAlchemy models, async pool, seed.py, seed_admin.py
│   │   ├── monitoring/        # Structured redacted JSON logging, X-Request-ID, OTel/LangSmith hooks
│   │   ├── schemas/           # Pydantic v2 contracts
│   │   ├── services/          # Search FTS/filters, maintenance, analytics & reports
│   │   ├── tools/             # Role-scoped visitor & admin voice tools
│   │   ├── voice/             # Sessions/fencing, Groq/Gemini free router, Whisper & native audio
│   │   └── ws/                # WebSocket gateway + Redis Pub/Sub bridge
│   ├── alembic/versions/      # 0001_initial_schema, 0002_job_applications
│   ├── worker/                # Redis Streams background worker (expiry, rollups, reports)
│   └── tests/                 # 15+ Pytest integration, RBAC, voice, concurrency & race tests
├── infra/
│   ├── docker-compose.yml       # Local dev stack (PG, Redis, backend, frontend)
│   ├── docker-compose.fast.yml  # Fast compiled local Next.js override (~50ms page loads)
│   ├── docker-compose.prod.yml  # Production stack (+ worker + Caddy HTTPS, internal DB/Redis)
│   ├── Caddyfile                # Automatic TLS reverse proxy
│   └── postgres/init.sql        # pgcrypto, pg_trgm, langgraph schema
├── tests/
│   ├── load/voicepilot_load.js  # k6 concurrency & latency script
│   └── smoke/prod_smoke.py      # Read-only launch smoke check
├── .github/workflows/ci.yml     # GitHub Actions CI (Postgres, Redis, Pytest, TSC, Next build)
└── docs/                        # Complete architecture & planning specs
```

---

## Quick Start (Windows Command Prompt)

### 1. Copy Environment Files & Add Keys
```cmd
cd /d C:\Projects\Voice
copy .env.example .env
copy frontend\.env.example frontend\.env.local
```
Edit `C:\Projects\Voice\.env` (never commit `.env` to GitHub!) and add your free keys:
```env
GROQ_API_KEY=<your-groq-key>
GROQ_MODEL=openai/gpt-oss-20b
GEMINI_API_KEY=<your-gemini-key>
GEMINI_MODEL=gemini-3.5-flash-lite
```
*(Optional: add `OPENAI_API_KEY=sk-...` if you want to enable paid OpenAI Realtime WebRTC.)*

### 2. Start the Stack (Fast Local Mode — Recommended)
```cmd
docker desktop start
docker compose -f infra\docker-compose.yml -f infra\docker-compose.fast.yml --env-file .env up -d --build --renew-anon-volumes
```
*(Use only `-f infra\docker-compose.yml` if you want live `next dev` hot-reload while editing UI files.)*

### 3. First-Time Database Setup
```cmd
docker compose -f infra\docker-compose.yml exec backend alembic upgrade head
docker compose -f infra\docker-compose.yml exec backend python -m app.db.seed
docker compose -f infra\docker-compose.yml exec backend python -m app.db.seed_admin
```

### 4. Open in Your Browser
- **Website:** `http://localhost:3000`
- **API Docs (Swagger UI):** `http://localhost:8000/docs`
- **Health / Readiness:** `http://localhost:8000/api/v1/readyz`
- **Admin Login (separate):** `http://localhost:3000/admin/login`
  - Default local-dev email: `admin@voicepilot.com`
  - Default local-dev password: `ChangeMeAdmin!2026` *(override with `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before deploying!)*

### 5. Useful Commands
```cmd
:: Check running containers
docker compose -f infra\docker-compose.yml ps

:: Inspect saved voice conversations in PostgreSQL
docker compose -f infra\docker-compose.yml exec postgres psql -U voicepilot -d voicepilot -c "SELECT speaker, content, tool_meta->>'provider' AS provider, created_at FROM voice_messages ORDER BY created_at DESC LIMIT 20;"

:: Stop everything (keeps PostgreSQL data saved)
docker compose -f infra\docker-compose.yml down
```

---

## Testing & Verification

```cmd
:: Full backend test suite (15+ tests: health, FTS, auth, RBAC, voice, 10-session concurrency)
docker compose -f infra\docker-compose.yml exec backend pytest

:: Frontend typecheck & production build
docker compose -f infra\docker-compose.yml exec frontend npm run typecheck
docker compose -f infra\docker-compose.yml exec frontend npm run build

:: Launch smoke checks (backend + frontend + SEO + security headers)
python tests\smoke\prod_smoke.py http://localhost:3000

:: Optional k6 load test (10-15 concurrent VUs, zero OpenAI spend)
k6 run tests\load\voicepilot_load.js
```

---

## Documentation

- [Product Requirements Document (PRD)](docs/prd.md)
- [System Architecture](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database-schema.md)
- [API, WebSocket & Voice Tool Contracts](docs/api-contracts.md)
- [12-Phase Development Roadmap](docs/roadmap.md)
- [Testing Strategy](docs/testing-strategy.md)
- [Security Review Checklist](docs/security-review.md)
- [SEO & Google AdSense Readiness Checklist](docs/seo-adsense-checklist.md)
- [Production Deployment & Rollback Runbook](docs/deployment.md)

---

## Security Notes

- **Never** commit `.env`, `.env.local`, API keys, or database dumps (protected by `.gitignore`).
- **Never** place `OPENAI_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, or `JWT_SECRET` in `NEXT_PUBLIC_*` frontend variables — set them only in backend environment variables (e.g., Render / Railway / VPS secrets).
- Before going live on a public domain, change `JWT_SECRET`, `POSTGRES_PASSWORD`, and admin credentials, enable `SESSION_COOKIE_SECURE=true`, and deploy using [infra/docker-compose.prod.yml](infra/docker-compose.prod.yml).
