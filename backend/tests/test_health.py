from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_healthz_returns_ok() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/v1/healthz")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "ts" in data


@pytest.mark.asyncio
async def test_readyz_returns_200_when_dependencies_healthy() -> None:
    with (
        patch("app.api.health.ping_database", new=AsyncMock(return_value=(True, None))),
        patch("app.api.health.ping_redis", new=AsyncMock(return_value=(True, None))),
    ):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.get("/api/v1/readyz")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready"
    assert data["checks"]["postgres"]["ok"] is True
    assert data["checks"]["redis"]["ok"] is True


@pytest.mark.asyncio
async def test_readyz_returns_503_when_dependency_fails() -> None:
    with (
        patch("app.api.health.ping_database", new=AsyncMock(return_value=(False, "conn refused"))),
        patch("app.api.health.ping_redis", new=AsyncMock(return_value=(True, None))),
    ):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.get("/api/v1/readyz")

    assert response.status_code == 503
    data = response.json()
    assert data["status"] == "degraded"
    assert data["checks"]["postgres"]["ok"] is False
    assert data["checks"]["redis"]["ok"] is True
