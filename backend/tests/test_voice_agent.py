from unittest.mock import AsyncMock, MagicMock, patch
from uuid import UUID

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.core.config import get_settings
from app.db.models import VoiceSession
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app
from app.tools.visitor import get_realtime_tool_definitions


def test_guest_tool_definitions_exclude_admin_tools() -> None:
    tools = get_realtime_tool_definitions("guest")
    names = {t["name"] for t in tools}
    assert "search_jobs" in names
    assert "compare_jobs" in names
    assert "admin_list_pending_jobs" not in names
    assert "admin_propose_delete_job" not in names


@pytest.mark.asyncio
async def test_voice_session_isolation_tools_and_fencing() -> None:
    await engine.dispose()
    created_sids: list[UUID] = []

    async with AsyncSessionLocal() as session:
        await seed_database(session)

    transport = ASGITransport(app=app)
    try:
        async with (
            AsyncClient(transport=transport, base_url="http://test") as visitor_a,
            AsyncClient(transport=transport, base_url="http://test") as visitor_b,
        ):
            # 1. Cached <=60s welcome intro works publicly.
            intro = await visitor_a.get("/api/v1/voice/intro")
            assert intro.status_code == 200
            assert intro.json()["duration_seconds"] <= 60

            # 2. Create two isolated anonymous voice sessions.
            res_a = await visitor_a.post("/api/v1/voice/sessions")
            res_b = await visitor_b.post("/api/v1/voice/sessions")
            assert res_a.status_code == 201 and res_b.status_code == 201
            sid_a = res_a.json()["session_id"]
            sid_b = res_b.json()["session_id"]
            created_sids.extend([UUID(sid_a), UUID(sid_b)])

            # 3. Cross-session isolation: Visitor B cannot read/cancel/run tools on A.
            assert (await visitor_b.get(f"/api/v1/voice/sessions/{sid_a}")).status_code == 403
            assert (
                await visitor_b.post(
                    f"/api/v1/voice/sessions/{sid_a}/cancel", json={"reason": "hijack"}
                )
            ).status_code == 403

            # 4. Ephemeral OpenAI Realtime token endpoint never exposes master API key.
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = {"value": "ek_ephemeral_test_123", "expires_at": 1800000000}
            mock_client = AsyncMock()
            mock_client.__aenter__.return_value = mock_client
            mock_client.post.return_value = mock_resp

            real_settings = get_settings()
            with (
                patch("app.voice.sessions.get_settings") as mock_settings,
                patch("app.voice.sessions.httpx.AsyncClient", return_value=mock_client),
            ):
                mock_settings.return_value.jwt_secret = real_settings.jwt_secret
                mock_settings.return_value.session_cookie_secure = (
                    real_settings.session_cookie_secure
                )
                mock_settings.return_value.openai_api_key = "sk-master-secret-never-leak"
                mock_settings.return_value.openai_realtime_model = "gpt-realtime"
                mock_settings.return_value.openai_realtime_voice = "alloy"
                tok_res = await visitor_a.post(f"/api/v1/voice/sessions/{sid_a}/realtime-token")
                assert tok_res.status_code == 200
                assert tok_res.json()["client_secret"] == "ek_ephemeral_test_123"
                assert "sk-master-secret-never-leak" not in tok_res.text

            # 5. Visitor searches "Java developer jobs for freshers" via LangGraph.
            search_res = await visitor_a.post(
                f"/api/v1/voice/sessions/{sid_a}/tools/search_jobs",
                json={"arguments": {"q": "Java", "freshers_only": True}, "generation_id": 0},
            )
            assert search_res.status_code == 200
            search_body = search_res.json()
            assert search_body["status"] == "completed"
            assert search_body["data"]["total"] >= 1
            cmd_types = [c["type"] for c in search_body["ui_commands"]]
            assert "ui.navigate" in cmd_types
            assert "ui.set_filters" in cmd_types
            assert "ui.render_jobs" in cmd_types

            # 6. Guest asking for job details by ordinal ("1") is redirected to /login.
            detail_res = await visitor_a.post(
                f"/api/v1/voice/sessions/{sid_a}/tools/get_job_details",
                json={"arguments": {"job_ref": "1"}, "generation_id": 0},
            )
            assert detail_res.status_code == 200
            assert detail_res.json()["status"] == "completed"
            assert detail_res.json()["data"]["auth_required"] is True
            assert any(c["type"] == "ui.navigate" for c in detail_res.json()["ui_commands"])

            # 7. Guest attempting save_job is politely redirected to /login.
            save_res = await visitor_a.post(
                f"/api/v1/voice/sessions/{sid_a}/tools/save_job",
                json={"arguments": {"job_ref": "1"}, "generation_id": 0},
            )
            assert save_res.status_code == 200
            assert save_res.json()["data"]["auth_required"] is True

            # 8. Unauthorized/admin tool blocked by LangGraph authorize node.
            forb_res = await visitor_a.post(
                f"/api/v1/voice/sessions/{sid_a}/tools/admin_delete_job",
                json={"arguments": {}, "generation_id": 0},
            )
            assert forb_res.status_code == 200
            assert forb_res.json()["status"] == "forbidden"

            # 9. Barge-in fencing: cancel bumps generation_id -> stale gen=0 call is superseded.
            cancel_res = await visitor_a.post(
                f"/api/v1/voice/sessions/{sid_a}/cancel",
                json={"reason": "user_barge_in"},
            )
            assert cancel_res.status_code == 200
            new_gen = cancel_res.json()["new_generation_id"]
            assert new_gen >= 1

            stale_res = await visitor_a.post(
                f"/api/v1/voice/sessions/{sid_a}/tools/search_jobs",
                json={"arguments": {"q": "Python"}, "generation_id": 0},
            )
            assert stale_res.status_code == 200
            assert stale_res.json()["status"] == "superseded"
            assert stale_res.json()["ui_commands"] == []
    finally:
        async with AsyncSessionLocal() as session:
            if created_sids:
                await session.execute(delete(VoiceSession).where(VoiceSession.id.in_(created_sids)))
                await session.commit()
        await engine.dispose()
