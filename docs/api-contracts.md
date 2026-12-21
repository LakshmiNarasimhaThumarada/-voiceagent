# API, WebSocket & Voice Tool Contracts (v1)

> **Base REST Path:** `/api/v1`  
> **WebSocket Path:** `/ws/sessions/{session_id}`  
> **Auth:** HttpOnly signed JWT/session cookie for `seeker`/`admin`; signed anonymous cookie for `guest` voice sessions.

---

## 1. Public Portal REST API (No Auth Required)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/jobs` | Paginated search & filter: `q`, `category`, `sector` (`government\|private`), `work_mode`, `location`, `salary_min_lpa`, `exp_max_years`, `freshers_only`, `qualification`, `closing_within_days`, `sort` (`latest\|closing_soon\|salary_desc`), `page`, `limit` (max 50). Returns `status='published'` only. |
| `GET` | `/jobs/compare?ids=uuid1,uuid2,uuid3` | Side-by-side normalized fields for 2–3 published jobs. |
| `GET` | `/jobs/{slug}` | Full published job detail + `JobPosting` JSON-LD payload. |
| `GET` | `/categories` | Active categories with live published job counts (used by nav & filters). |
| `GET` | `/articles` | Paginated published career articles (`topic`, `q`, `page`, `limit`). |
| `GET` | `/articles/{slug}` | Full article markdown/metadata. |
| `GET` | `/exams` | Paginated published exam notifications & guides (`status=upcoming\|active`). |
| `GET` | `/exams/{slug}` | Full exam guide. |
| `POST` | `/contact` | Rate-limited contact form submission. |
| `GET` | `/sitemap-data` | Compact slug/lastmod lists for Next.js dynamic `sitemap.ts`. |
| `GET` | `/healthz` | Liveness probe. |
| `GET` | `/readyz` | Readiness probe (PostgreSQL + Redis + worker heartbeat). |

---

## 2. Authentication & Job Seeker REST API

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Create `seeker` account (email + password, Argon2 hash). |
| `POST` | `/auth/login` | Public | Issue HttpOnly access/refresh cookies. |
| `POST` | `/auth/logout` | Any | Revoke session & clear cookies. |
| `GET` | `/auth/me` | Seeker/Admin | Current user + role + profile summary. |
| `GET/PUT` | `/seeker/profile` | Seeker/Admin | Read/update education, skills, preferred location, work mode, min LPA, govt preference. |
| `GET` | `/seeker/saved-jobs` | Seeker/Admin | List bookmarked jobs. |
| `POST` | `/seeker/saved-jobs/{job_id}` | Seeker/Admin | Save job (idempotent). |
| `DELETE` | `/seeker/saved-jobs/{job_id}` | Seeker/Admin | Remove saved job. |
| `POST` | `/jobs/{job_id}/events` | Any | Track `viewed` / `apply_clicked` / `official_notification_clicked` analytics event. |
| `GET` | `/seeker/history` | Seeker/Admin | Recent viewed/applied links + past voice session summaries. |

---

## 3. Admin REST API (`role = admin` required server-side)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/admin/jobs` | List jobs across all statuses (`draft\|pending\|published\|rejected\|expired`), filter `expiring_in_days` (e.g., `1` for tomorrow). |
| `POST` | `/admin/jobs` | Create job notification (default `draft` or `pending`). |
| `PATCH` | `/admin/jobs/{job_id}` | Edit job fields / deadline. |
| `POST` | `/admin/jobs/{job_id}/publish` | Validate required fields & publish job. |
| `POST` | `/admin/jobs/{job_id}/reject` | Reject pending job with reason. |
| `DELETE` | `/admin/jobs/{job_id}` | Soft-archive or delete job (records `audit_logs`). |
| `GET/POST/PATCH` | `/admin/articles` & `/{id}` | Manage original career articles. |
| `GET/POST/PATCH` | `/admin/exams` & `/{id}` | Manage exam notifications & guides. |
| `GET` | `/admin/analytics/summary` | Traffic stats, top searches, apply clicks, active vs. expiring jobs. |
| `POST` | `/admin/reports/weekly` | Enqueue weekly jobs report on Redis Streams (`report_id`). |
| `GET` | `/admin/reports` | List generated reports. |
| `GET` | `/admin/confirmations` | List pending two-step voice confirmations. |
| `POST` | `/admin/confirmations/{id}/approve` | **Atomic commit** of a pending voice mutation + `audit_logs` insert. |
| `POST` | `/admin/confirmations/{id}/reject` | Cancel pending voice mutation. |
| `GET` | `/admin/audit-logs` | Paginated immutable audit log viewer. |

---

## 4. Voice Session & Realtime GA API

| Method | Endpoint | Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/voice/intro` | Any | Cached ≤60s welcome audio URL + transcript + duration. |
| `POST` | `/voice/sessions` | Any | Create isolated `voice_session` scoped to current caller role (`guest\|seeker\|admin`). |
| `GET` | `/voice/sessions/{session_id}` | Owner | Recover session state, `current_generation_id`, recent messages, UI filter snapshot. |
| `POST` | `/voice/sessions/{session_id}/realtime-token` | Owner | Server calls OpenAI GA `POST /v1/realtime/client_secrets` with **role-scoped tool definitions** and returns `{ client_secret: "ek_...", expires_at, webrtc_url, model, voice }`. |
| `POST` | `/voice/sessions/{session_id}/tools/{tool_name}` | Owner + RBAC | Execute LangGraph-backed tool call forwarded from `RTCDataChannel`. Re-checks RBAC and `generation_id` server-side. |
| `POST` | `/voice/sessions/{session_id}/cancel` | Owner | Increment `generation_id`, cancel active `task_id` in Redis. |
| `DELETE` | `/voice/sessions/{session_id}` | Owner | Close session & clean up Redis keys. |

> **Security invariant:** Tool authorization is **never** trusted from the client or the LLM prompt. Even if a guest client tries to invoke `/tools/admin_request_create_job`, FastAPI rejects it with `403 FORBIDDEN`.

---

## 5. WebSocket Protocol (`/ws/sessions/{session_id}`)

### Common Envelope
```json
{
  "type": "ui.set_filters",
  "session_id": "uuid",
  "turn_id": "uuid",
  "task_id": "uuid",
  "generation_id": 7,
  "ts": "2026-12-19T08:15:00Z",
  "payload": {}
}
```

### Client → Server Events
| `type` | `payload` | Purpose |
| :--- | :--- | :--- |
| `client.hello` | `{ last_generation_id, current_route }` | Re-sync state after reconnect. |
| `voice.turn_started` | `{ source: "vad" \| "manual" }` | Start new `turn_id`; increment `generation_id` & cancel stale task if running. |
| `voice.transcript_final` | `{ role: "user" \| "assistant", text }` | Persist transcript turn in `voice_messages`. |
| `task.cancel` | `{ task_id, reason }` | Explicit cancel button / barge-in. |
| `ui.route_changed` | `{ route, active_job_slug? }` | Keeps voice context aware of manual clicking/navigation. |

### Server → Client Declarative UI Commands
| `type` | `payload` | Frontend Action |
| :--- | :--- | :--- |
| `ui.navigate` | `{ route: "/jobs/government", params?: {} }` | Next.js `router.push(...)` to an allowlisted internal route. |
| `ui.set_filters` | `{ q?, category?, sector?, work_mode?, location?, salary_min_lpa?, freshers_only?, closing_within_days? }` | Sync URL query params + visible filter bar state. |
| `ui.render_jobs` | `{ jobs[], total, page, applied_filters }` | Update visible job list (ignored if stale `generation_id`). |
| `ui.open_job` | `{ slug, section?: "eligibility" \| "apply" }` | Navigate to `/jobs/[slug]` and scroll to section. |
| `ui.compare_jobs` | `{ jobs[] }` | Open side-by-side comparison modal/drawer (2–3 jobs). |
| `ui.open_external_url` | `{ url, job_id, label }` | Highlight official link / trigger safe user-visible link card (`https://` only). |
| `ui.request_confirmation` | `{ confirmation_id, action_type, summary_text, before_snapshot, after_payload, expires_at }` | Render Admin Approve / Reject modal. |
| `ui.toast` | `{ level: "info" \| "success" \| "warning" \| "error", message }` | Show non-blocking status feedback. |
| `task.status` | `{ status, stage, message }` | Update voice activity indicator. |
| `task.cancelled` | `{ task_id, superseded_by_generation_id }` | Confirm stale task aborted. |

---

## 6. Role-Scoped Voice Tool Contracts

### A. Guest & Job Seeker Tools (Read-Only + Profile-Safe)
| Tool | Key Arguments | Side Effect |
| :--- | :--- | :--- |
| `navigate_to_page` | `page` (enum of allowlisted routes) | Emits `ui.navigate`. |
| `search_jobs` | `q?`, `category?`, `sector?`, `work_mode?`, `location?`, `salary_min_lpa?`, `freshers_only?`, `qualification?`, `closing_within_days?`, `page?` | Queries PostgreSQL, emits `ui.navigate` + `ui.set_filters` + `ui.render_jobs`. |
| `get_job_details` | `job_id` or `slug` or `ordinal` | Reads DB, returns eligibility/salary/deadline summary, emits `ui.open_job`. |
| `compare_jobs` | `job_refs[]` (2–3 IDs/ordinals) | Reads DB, emits `ui.compare_jobs`. |
| `explain_job_match` | `job_ref`, `user_criteria?` | Explains match vs. seeker profile or spoken criteria. |
| `open_application_link` | `job_ref` | Validates `https://` URL, logs `apply_clicked`, emits `ui.open_external_url`. |
| `get_help_how_to_apply` | `job_ref?` | Returns verified `how_to_apply_md` instructions. |
| `save_job` *(Seeker/Admin only)* | `job_ref` | Saves bookmark; if `guest`, prompts sign-in (`ui.navigate("/login")`). |
| `list_saved_jobs` *(Seeker/Admin only)* | — | Navigates to `/dashboard?tab=saved`. |
| `read_article_or_exam` | `type` (`article\|exam`), `q` | Searches published articles/exams & navigates. |

### B. Admin Tools (`role = admin` ONLY — injected into session only for authenticated admins)
| Tool | Confirmation Required? | Behavior |
| :--- | :--- | :--- |
| `admin_list_pending_jobs` | No (read-only) | Queries `status='pending'`, navigates `/admin?tab=jobs&status=pending`. |
| `admin_list_expiring_jobs` | No (read-only) | Queries `closing_date <= today + days` (default `1`). |
| `admin_get_traffic_stats` | No (read-only) | Reads `analytics_daily` rollup. |
| `admin_generate_weekly_report` | No (async report job) | Enqueues Redis Streams report job; pushes toast when complete. |
| `admin_propose_create_job` | **Yes (2-step)** | Creates `pending_confirmations` row + shows diff modal. |
| `admin_propose_update_deadline` | **Yes (2-step)** | Creates `pending_confirmations` row with before/after deadline. |
| `admin_propose_publish_job` | **Yes (2-step)** | Creates `pending_confirmations` row. |
| `admin_propose_delete_job` | **Yes (2-step)** | Creates `pending_confirmations` row. |
| `confirm_pending_action` | Voice confirm helper | Only approves when an active confirmation card is already open for this admin session **and** caller repeats explicit confirmation intent; otherwise directs admin to button. |

---

## 7. Redis Keyspace

| Key | Type | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `gen:{session_id}` | Integer | 2h | Monotonic barge-in fencing counter |
| `cancel:{session_id}:{task_id}` | String (`"1"`) | 10m | Active cancellation flag |
| `events:{session_id}` | Pub/Sub | Ephemeral | Real-time WS fan-out across FastAPI replicas |
| `stream:bg_tasks` | Stream | Bounded | Background jobs: `expire_jobs`, `weekly_report`, `analytics_rollup` |
| `cache:jobs:{query_hash}` | JSON | 60s | Short cache for hot public search queries |
| `rl:{scope}:{identifier}` | Counter | 60s | Rate limiting (contact, auth, realtime token minting) |
| `hb:worker:{worker_id}` | Timestamp | 30s | Worker liveness for `/readyz` |
