# Security & Hardening Review (Phase 10)

| Control Area | Implementation | Status |
| :--- | :--- | :--- |
| **OpenAI API Key Isolation** | Master `OPENAI_API_KEY` stays strictly in backend `.env`. Browser receives only short-lived `ek_...` secrets from `POST /api/v1/voice/sessions/{id}/realtime-token`. | Verified (`test_voice_agent.py`) |
| **Password Storage** | Argon2id hashing via `argon2-cffi`. | Verified (`test_auth_and_seeker.py`) |
| **Session Cookies & Auth** | `HttpOnly`, `SameSite=Lax`, `Secure` (enabled in prod via `SESSION_COOKIE_SECURE=true`). HS256 JWTs require `type="access"` and `exp`. | Verified |
| **RBAC Enforcement** | Server-side `require_admin` dependency on all `/admin/*` endpoints + LangGraph `authorize_node` dual-check (`user.role == "admin"` and `session.role_snapshot == "admin"`). | Verified (`test_admin_api.py`, `test_admin_voice.py`) |
| **Privilege Escalation Guard** | `POST /auth/register` always sets `role="seeker"`, ignoring client-supplied roles. | Verified |
| **2-Step Confirmation Gate** | Mutating admin voice tools write only to `pending_confirmations` (10m TTL, owner-bound, `with_for_update()` lock) + `audit_logs(source="voice_confirmed")`. | Verified |
| **Cross-Session Isolation** | Signed `vp_guest_sid` cookie + `user_id` check on REST and WebSocket endpoints (`403` / WS `1008`). | Verified (`test_concurrency.py`) |
| **Open-Redirect / XSS / URL Safety** | Pydantic enforces `https://` on `apply_url` & `official_url`; frontend dispatcher enforces internal route allowlist + `https:` external links. | Verified |
| **SQL Injection** | Parameterized SQLAlchemy 2.x ORM queries everywhere (zero raw string concatenation). | Verified |
| **HTTP Security Headers** | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: microphone=(self)`. | Verified (`test_concurrency.py`) |
| **Rate Limiting** | Redis-backed limits on `/contact`, `/auth/login`, and `/realtime-token`. | Verified |
| **Log Privacy** | Structured request logs exclude cookies, tokens, request bodies, and raw audio. | Verified |

## Production Checklist (Complete in Phase 11)
- [ ] Replace placeholder `JWT_SECRET` and `POSTGRES_PASSWORD` with strong random secrets.
- [ ] Set `SESSION_COOKIE_SECURE=true`, `DEBUG=false`, `APP_ENV=production`.
- [ ] Restrict `CORS_ORIGINS` strictly to your real HTTPS domain.
- [ ] Confirm `grep -R "sk-" frontend/.next` returns zero matches.
