# Testing Strategy — Voice-Controlled AI Jobs Portal

> **Core Rule:** No phase advances until its testing gate passes. See [roadmap.md](roadmap.md) for the full 12-phase sequence.

---

## 1. Test Pyramid & Suites

| Layer | Location | Tools | What It Verifies |
| :--- | :--- | :--- | :--- |
| **Unit** | `backend/tests/unit/`, `frontend/` | Pytest, Vitest/TSC | Schema validation, salary/date filter builders, `generation_id` fencing, UI-command Zod parsing, role checks, SEO/JSON-LD generators. |
| **Integration** | `backend/tests/integration/` | Pytest + HTTPX + Docker PG/Redis | Alembic migrations, `search_tsv` + `pg_trgm` + structured SQL filters, `published`-only public queries, auth/RBAC isolation, saved jobs, `pending_confirmations` atomic commit + `audit_logs`, Redis Streams background workers. |
| **Security & RBAC** | `backend/tests/security/` | Pytest + HTTPX | Guest/seeker blocked from `/admin/*` & admin voice tools (`403`); cross-user profile/saved-job access blocked; external apply URL rejects non-`https` / `javascript:`; zero `OPENAI_API_KEY` in Next.js build output. |
| **Concurrency & Race** | `backend/tests/concurrency/` | Pytest asyncio | **10+ simultaneous isolated voice sessions** with zero cross-session leakage; barge-in cancellation race test (late result with stale `generation_id` dropped). |
| **E2E & Accessibility** | `tests/e2e/` | Playwright | All 19 pages responsive (mobile/tablet/desktop), keyboard navigation, manual + declarative UI-command flows, Admin confirmation modal, Lighthouse SEO/A11y ≥ 90, `JobPosting` JSON-LD validation. |
| **Voice E2E** | `tests/e2e/voice/` | Manual + scripted smoke checklist | Cached ≤60s welcome audio + barge-in; real OpenAI Realtime GA WebRTC round-trips for all target visitor & admin commands. |
| **Load** | `tests/load/` | k6 | Public REST search & WS/session concurrency (10–25+ VUs) with mocked OpenAI token minting — REST p95 < 200 ms, WS ack p95 < 150 ms, error rate < 1%. |

---

## 2. Critical Acceptance Scenarios

1. **Structured Voice Filters (Phase 3 & 7):**
   - *"Find Java developer jobs for freshers"* returns only `published` Java jobs with `exp_min_years = 0`.
   - *"Remote jobs in Hyderabad"* filters `work_mode = 'remote'` + location.
   - *"Salaries above 5 LPA"* excludes `salary_max_lpa IS NULL` (never invents missing salaries).
   - *"Government jobs closing this week"* checks `sector = 'government'` and `closing_date` within 7 days.
2. **Barge-In & Stale Result Fencing (Phase 6 & 10):**
   - Trigger search A (`gen=1`), interrupt with search B (`gen=2`), let A finish after B → UI and DB reflect **only** B.
3. **Admin Two-Step Confirmation (Phase 8):**
   - Proposing a create/update/publish/delete creates a `pending_confirmations` row and leaves domain tables untouched until explicitly approved by the same `admin_user_id`.
   - Expired confirmation (>10 min) cannot execute.
4. **SEO & AdSense Readiness (Phase 9):**
   - SSR HTML contains full job/article content + `<title>`, meta description, canonical, and valid `JobPosting` JSON-LD.
   - Draft/pending/expired jobs return `404` publicly and are excluded from `sitemap.xml`.
   - No empty/thin categories appear in primary navigation.
