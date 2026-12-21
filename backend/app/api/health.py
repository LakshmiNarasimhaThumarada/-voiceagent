from datetime import UTC, datetime

from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.core.redis import ping_redis
from app.db.session import ping_database

router = APIRouter(tags=["health"])


@router.get("/healthz", summary="Process liveness check")
async def healthz() -> dict[str, str]:
    settings = get_settings()
    return {
        "status": "ok",
        "service": settings.app_name,
        "env": settings.app_env,
        "ts": datetime.now(UTC).isoformat(),
    }


@router.get("/readyz", summary="Dependency readiness check (PostgreSQL + Redis)")
async def readyz(response: Response) -> dict[str, object]:
    db_ok, db_error = await ping_database()
    redis_ok, redis_error = await ping_redis()
    all_ok = db_ok and redis_ok

    if not all_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return {
        "status": "ready" if all_ok else "degraded",
        "checks": {
            "postgres": {"ok": db_ok, "error": db_error},
            "redis": {"ok": redis_ok, "error": redis_error},
        },
        "ts": datetime.now(UTC).isoformat(),
    }
