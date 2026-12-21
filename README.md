# VoicePilot AI Jobs Portal

A **standalone, voice-first AI Jobs Portal** built with Next.js + TypeScript, FastAPI + LangGraph, PostgreSQL + SQLAlchemy + Alembic, Redis, and OpenAI Realtime API (GA WebRTC + WebSocket).

## Documentation (Phase 0)

- [Product Requirements Document (PRD)](docs/prd.md)
- [System Architecture](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database-schema.md)
- [API, WebSocket & Voice Tool Contracts](docs/api-contracts.md)
- [12-Phase Development Roadmap](docs/roadmap.md)
- [Testing Strategy](docs/testing-strategy.md)

## Repository Structure

```text
Voice/
├── frontend/          # Next.js (App Router) + TypeScript + Tailwind CSS
├── backend/           # Python + FastAPI + SQLAlchemy (async) + Alembic + LangGraph
├── infra/             # Docker Compose (PostgreSQL 16 + Redis 7) & DB init scripts
├── tests/             # Future E2E (Playwright) & load (k6) test suites
└── docs/              # Phase 0 architecture & specification documents
```

## Quick Start (Phase 1)

1. Copy environment templates:
   ```bash
   cp .env.example .env
   cp frontend/.env.example frontend/.env.local
   ```
2. Start PostgreSQL, Redis, backend, and frontend with Docker Compose:
   ```bash
   docker compose -f infra/docker-compose.yml --env-file .env up --build
   ```
3. Verify health endpoints:
   - Backend liveness: `http://localhost:8000/api/v1/healthz`
   - Backend readiness (PostgreSQL + Redis): `http://localhost:8000/api/v1/readyz`
   - Backend OpenAPI docs: `http://localhost:8000/docs`
   - Frontend: `http://localhost:3000`

### Local Development Without Dockerizing App Services

Start only the database & cache:
```bash
docker compose -f infra/docker-compose.yml --env-file .env up -d postgres redis
```

Backend:
```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Tests:
```bash
cd backend
pytest
```

Frontend:
```bash
cd frontend
npm install
npm run dev
```

## Security Note

- Keep `OPENAI_API_KEY`, `JWT_SECRET`, and database passwords strictly in backend `.env`.
- Never place secrets in `NEXT_PUBLIC_*` frontend variables.
