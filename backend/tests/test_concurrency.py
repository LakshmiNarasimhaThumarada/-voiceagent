import asyncio
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.db.models import User, VoiceSession
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app


@pytest.mark.asyncio
async def test_ten_concurrent_isolated_voice_sessions_and_barge_in_storm() -> None:
    await engine.dispose()
    created_sids: list[UUID] = []
    emails = [f"conc_{i}_{uuid4().hex[:6]}@example.com" for i in range(10)]

    async with AsyncSessionLocal() as db:
        await seed_database(db)

    queries = [
        {"q": "Java", "freshers_only": True},
        {"work_mode": "remote", "location": "Hyderabad"},
        {"sector": "government", "closing_within_days": 7},
        {"category": "banking"},
        {"category": "healthcare"},
        {"category": "engineering"},
        {"category": "internships"},
        {"q": "Python"},
        {"salary_min_lpa": 5},
        {"sector": "private", "work_mode": "hybrid"},
    ]

    transport = ASGITransport(app=app)
    clients = [AsyncClient(transport=transport, base_url="http://test") for _ in range(10)]
    try:
        # Register 10 distinct users and create 10 isolated sessions simultaneously.
        reg_responses = await asyncio.gather(
            *(
                clients[i].post(
                    "/api/v1/auth/register",
                    json={
                        "full_name": f"User {i}",
                        "email": emails[i],
                        "password": "Password123!",
                    },
                )
                for i in range(10)
            )
        )
        for res in reg_responses:
            assert res.status_code == 201

        create_responses = await asyncio.gather(
            *(c.post("/api/v1/voice/sessions") for c in clients)
        )
        sids = []
        for res in create_responses:
            assert res.status_code == 201
            sid = res.json()["session_id"]
            sids.append(sid)
            created_sids.append(UUID(sid))

        assert len(set(sids)) == 10

        # Execute 10 distinct searches concurrently and verify zero cross-session bleed.
        tool_responses = await asyncio.gather(
            *(
                clients[i].post(
                    f"/api/v1/voice/sessions/{sids[i]}/tools/search_jobs",
                    json={"arguments": queries[i], "generation_id": 0},
                )
                for i in range(10)
            )
        )
        for i, res in enumerate(tool_responses):
            assert res.status_code == 200
            body = res.json()
            assert body["status"] == "completed"
            for cmd in body["ui_commands"]:
                assert cmd["session_id"] == sids[i]

        # Verify every neighbor pair is strictly forbidden (403).
        cross_checks = await asyncio.gather(
            *(clients[i].get(f"/api/v1/voice/sessions/{sids[(i + 1) % 10]}") for i in range(10))
        )
        for res in cross_checks:
            assert res.status_code == 403

        # Barge-in storm on session 0: 5 rapid cancels keep generation_id monotonic.
        cancel_gens = []
        for n in range(5):
            c_res = await clients[0].post(
                f"/api/v1/voice/sessions/{sids[0]}/cancel",
                json={"reason": f"barge_in_{n}"},
            )
            assert c_res.status_code == 200
            cancel_gens.append(c_res.json()["new_generation_id"])
        assert cancel_gens == sorted(cancel_gens)
        assert cancel_gens[-1] >= 5

        for stale_gen in (0, 2):
            stale_res = await clients[0].post(
                f"/api/v1/voice/sessions/{sids[0]}/tools/search_jobs",
                json={"arguments": {"q": "Java"}, "generation_id": stale_gen},
            )
            assert stale_res.status_code == 200
            assert stale_res.json()["status"] == "superseded"
            assert stale_res.json()["ui_commands"] == []
    finally:
        await asyncio.gather(*(c.aclose() for c in clients))
        async with AsyncSessionLocal() as db:
            if created_sids:
                await db.execute(delete(VoiceSession).where(VoiceSession.id.in_(created_sids)))
            await db.execute(delete(User).where(User.email.in_(emails)))
            await db.commit()
        await engine.dispose()


@pytest.mark.asyncio
async def test_security_and_request_id_headers_present() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/healthz")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert "microphone=(self)" in (res.headers.get("Permissions-Policy") or "")
    assert res.headers.get("X-Request-ID")
