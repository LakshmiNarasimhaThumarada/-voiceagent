# 12-Phase Development Roadmap — Voice-Controlled AI Jobs Portal

> **Core rule:** Build and test the real jobs portal **first**, then layer real-time voice control and admin voice workflows on top of proven APIs. **No phase advances until its testing gate passes.**

---

## Roadmap Overview

```mermaid
flowchart LR
    P0["P0: PRD & Architecture"] --> P1["P1: Project Setup"]
    P1 --> P2["P2: UI/UX (19 Pages)"]
    P2 --> P3["P3: Backend, DB & Search"]
    P3 --> P4["P4: Auth & Seeker Dashboard"]
    P4 --> P5["P5: Admin CMS & Analytics"]
    P5 --> P6["P6: Voice Plane (WebRTC)"]
    P6 --> P7["P7: LangGraph + Visitor Voice"]
    P7 --> P8["P8: Admin Voice + Confirmations"]
    P8 --> P9["P9: Content, SEO & AdSense"]
    P9 --> P10["P10: Testing, Concurrency & Security"]
    P10 --> P11["P11: Docker Deploy & Launch"]
```

---

### Phase 0 — Product Planning and System Architecture *(Complete)*
- **Goal:** Finalize scope, roles, architecture, DB schema, API contracts, and roadmap before coding.
- **Deliverables:** [prd.md](prd.md), [architecture.md](architecture.md), [database-schema.md](database-schema.md), [api-contracts.md](api-contracts.md), [roadmap.md](roadmap.md).
- **Testing Gate:** User reviews and signs off on Phase 0 docs.

### Phase 1 — Project Setup and Development Environment
- **Goal:** Establish the working full-stack monorepo foundation.
- **Tasks:** Create `frontend/` (Next.js + TypeScript + Tailwind/CSS Modules), `backend/` (FastAPI + SQLAlchemy + Alembic), `infra/docker-compose.yml` (PostgreSQL + Redis), `.env.example` files, Git/GitHub setup, dev/test configs, `/healthz` and `/readyz` endpoints.
- **Testing Gate:** `docker compose up` boots clean; Alembic connects to Postgres; Redis ping passes; Next.js loads; Pytest smoke test passes.

### Phase 2 — Website UI/UX Development (19 Pages)
- **Goal:** Build a polished, responsive, accessible jobs portal UI using typed mock data matching the API contract.
- **Pages:** Homepage, Latest Jobs, Government, Private, IT & Software, Banking, Healthcare, Engineering, Internships, Job Details, Career Articles, Exam Notifications & Guides, About Us, Contact Us, Privacy Policy, Terms & Conditions, Login/Register, Job Seeker Dashboard, Admin Dashboard.
- **Testing Gate:** Responsive checks (mobile/tablet/desktop), zero broken nav links, keyboard navigation works, TypeScript build & lint clean.

### Phase 3 — Core Jobs Portal Backend, Database & Search
- **Goal:** Replace mock job/content feeds with real PostgreSQL queries and full-text + structured filtering.
- **Tasks:** SQLAlchemy models & Alembic migrations (all Phase 0 tables + indexes + `search_tsv` + `pg_trgm`), seed script with realistic verified sample data, Public REST API (`/jobs`, `/jobs/compare`, `/jobs/{slug}`, `/categories`, `/articles`, `/exams`, `/contact`), Redis query caching, background expiry sweep worker.
- **Testing Gate:** Pytest + HTTPX verifies every filter (`q`, `category`, `sector`, `work_mode`, `location`, `salary_min_lpa`, `freshers_only`, `closing_within_days`, comparison), pagination, and `published`-only visibility.

### Phase 4 — Authentication, Roles & Job Seeker Dashboard
- **Goal:** Secure user accounts, profiles, saved jobs, and application event tracking.
- **Tasks:** Argon2 hashing, HttpOnly JWT/cookie auth, RBAC dependencies (`guest`, `seeker`, `admin`), `/seeker/profile`, `/seeker/saved-jobs`, `/jobs/{id}/events`, `/seeker/history`, wire Login/Register & Seeker Dashboard.
- **Testing Gate:** Auth & RBAC integration tests (guest/seeker cannot hit admin routes; user A cannot view/modify user B's profile or saved jobs).

### Phase 5 — Conventional Admin Dashboard, CMS & Analytics
- **Goal:** Make the entire portal operable by admins **without** voice first, creating the exact service layer Phase 8 will call.
- **Tasks:** Admin CRUD for Jobs (draft → pending → published → rejected → expired), Articles, Exam Guides; expiring-soon filter; daily analytics rollup worker; weekly report generation worker; immutable `audit_logs`; wire Admin Dashboard UI.
- **Testing Gate:** Full lifecycle test (draft → pending → publish → appear publicly → expire → removed from public); analytics & weekly report worker tests pass.

### Phase 6 — Voice Assistant & Realtime Communication Plane
- **Goal:** Establish low-latency, secure two-way WebRTC voice communication + WebSocket control channel.
- **Tasks:** Cached ≤60s welcome audio & playback trigger, backend `POST /voice/sessions` & `POST /voice/sessions/{id}/realtime-token` (OpenAI Realtime **GA** `/v1/realtime/client_secrets` → `ek_...`), browser WebRTC client (`/v1/realtime/calls`), VAD barge-in & audio truncation, WebSocket gateway with `session_id`/`turn_id`/`task_id`/`generation_id` fencing.
- **Testing Gate:** Live two-way voice works; barge-in stops audio cleanly; zero `OPENAI_API_KEY` anywhere in Next.js build output; session reload recovers state.

### Phase 7 — LangGraph Agent & Visitor Voice Control Tools
- **Goal:** Make the entire job-seeker portal genuinely operable via natural voice commands.
- **Tasks:** LangGraph orchestrator + `AsyncPostgresSaver` memory, declarative UI-command dispatcher (`ui.navigate`, `ui.set_filters`, `ui.render_jobs`, `ui.open_job`, `ui.compare_jobs`, `ui.open_external_url`), all Guest/Seeker tools from `api-contracts.md`, graceful guest-to-login prompt for saving jobs, manual click/typing sync (`ui.route_changed`).
- **Testing Gate:** End-to-end voice test covers all target phrases (*freshers Java jobs, remote Hyderabad, >5 LPA, explain eligibility, compare 3 jobs, open apply link, government jobs closing this week, mid-search interruption*).

### Phase 8 — Admin Voice Control & Two-Step Confirmation Workflows
- **Goal:** Enable safe, RBAC-scoped voice operation of the Admin Dashboard.
- **Tasks:** Admin-only tool registration (never exposed to guests/seekers), read-only voice tools (pending posts, expiring tomorrow, traffic stats, weekly report), `pending_confirmations` table + modal UI diff preview + atomic approve/reject executor + `audit_logs` tagging (`source = voice_confirmed`).
- **Testing Gate:** Security tests confirm non-admins cannot invoke admin tools directly via API/WS; no mutating admin command commits without explicit approval; expired confirmations fail cleanly.

### Phase 9 — Original Content, SEO & Google AdSense Readiness
- **Goal:** Prepare a genuinely high-value, crawlable, policy-ready portal.
- **Tasks:** Publish initial batch of substantial original career articles & exam guides (no thin/auto-generated filler), dynamic `sitemap.ts`, `robots.txt`, canonical/OpenGraph tags, `JobPosting` JSON-LD validation, empty-category hiding, complete About/Contact/Privacy/Terms pages, mobile Core Web Vitals tuning.
- **Testing Gate:** Lighthouse SEO & Accessibility ≥ 90; Google Rich Results / JSON-LD schema validation passes; zero broken/empty category pages.

### Phase 10 — Concurrency, Security, Observability & Testing Hardening
- **Goal:** Validate production reliability across concurrent users and failure modes.
- **Tasks:** OpenTelemetry tracing across FastAPI/Redis/worker + LangSmith LangGraph tracing (PII/audio scrubbed), 10+ simultaneous isolated session concurrency suite, cancellation race-condition tests, k6 API/WS load tests, OWASP security review (XSS, SQLi, CSRF, SSRF/open-redirect, rate limits).
- **Testing Gate:** 10 concurrent sessions show zero state leakage; k6 meets p95 & <1% error targets; stale-result fencing passes under induced latency.

### Phase 11 — Production Deployment & Launch Smoke Tests
- **Goal:** Ship reproducibly with monitoring, backups, and verified live checks.
- **Tasks:** Production Docker images, reverse proxy + TLS (HTTPS/WSS), managed PostgreSQL & Redis (automated backups), secret management, CI/CD pipeline, error alerting, live read-only + WebRTC smoke suite.
- **Testing Gate:** Clean deployment from scratch passes `/readyz`, SSL/cookie checks, live job search, real voice round-trip, and rollback drill.
