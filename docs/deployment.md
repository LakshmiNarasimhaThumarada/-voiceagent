# Production Deployment & Rollback Runbook (Phase 11)

## 1. Prerequisites
- Linux VM / server with Docker + Docker Compose v2+
- Domain DNS `A` record pointing to your server IP (ports `80` and `443` open)
- Strong unique secrets (never reuse dev values!)

## 2. Configure `.env.prod`
Create `.env.prod` (never commit it):
```env
SITE_DOMAIN=jobs.yourdomain.com
FRONTEND_PUBLIC_URL=https://jobs.yourdomain.com
APP_NAME="VoicePilot AI Jobs Portal"
POSTGRES_DB=voicepilot
POSTGRES_USER=voicepilot
POSTGRES_PASSWORD=<strong-random-password>
JWT_SECRET=<64-char-random-secret>
OPENAI_API_KEY=<your-openai-key-with-realtime-access>
OPENAI_REALTIME_MODEL=gpt-realtime
OPENAI_REALTIME_VOICE=alloy
LANGSMITH_TRACING=false
LANGSMITH_API_KEY=
OTEL_EXPORTER_OTLP_ENDPOINT=
```

## 3. Deploy
```bash
docker compose -f infra/docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f infra/docker-compose.prod.yml --env-file .env.prod exec backend alembic upgrade head
```

## 4. Launch Smoke Tests
```bash
python tests/smoke/prod_smoke.py https://jobs.yourdomain.com
```
Then manually verify on the live HTTPS domain:
1. Public job search, filters, job detail `JobPosting` JSON-LD, `/robots.txt`, `/sitemap.xml`.
2. Guest clicks **Start Voice** → microphone permission prompt → live WebRTC conversation + barge-in.
3. Admin signs in → tests read-only voice query + 2-step confirmed deadline change.
4. Confirm `postgres` and `redis` ports are **not** publicly exposed (`5432`, `6379`).

## 5. Backups & Rollback
- **PostgreSQL backup (cron daily):**
  ```bash
  docker compose -f infra/docker-compose.prod.yml --env-file .env.prod exec -T postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > backup_$(date +%F).sql.gz
  ```
- **Rollback app containers:** Check out the previous Git tag/commit, re-run `up -d --build` (keep migrations backward-compatible before deleting old columns).
