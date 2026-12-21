from redis.asyncio import Redis

from app.core.config import get_settings

_redis_client: Redis | None = None


def get_redis_client() -> Redis:
    global _redis_client
    if _redis_client is None:
        settings = get_settings()
        _redis_client = Redis.from_url(settings.redis_url, decode_responses=True)
    return _redis_client


async def ping_redis() -> tuple[bool, str | None]:
    try:
        client = get_redis_client()
        pong = await client.ping()
        return (bool(pong), None if pong else "Redis ping returned falsy response")
    except Exception as exc:  # pragma: no cover - runtime connection error detail
        return (False, str(exc))


async def close_redis_client() -> None:
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None
