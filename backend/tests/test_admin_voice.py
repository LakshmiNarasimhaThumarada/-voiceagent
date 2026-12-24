from datetime import date, timedelta
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from app.auth.security import hash_password
from app.db.models import AuditLog, GeneratedReport, Job, PendingConfirmation, User, VoiceSession
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app
from app.tools.visitor import get_realtime_tool_definitions


def test_tool_definitions_strictly_scoped_by_role() -> None:
    guest_names = {t["name"] for t in get_realtime_tool_definitions("guest")}
    seeker_names = {t["name"] for t in get_realtime_tool_definitions("seeker")}
    admin_names = {t["name"] for t in get_realtime_tool_definitions("admin")}

    assert "admin_list_pending_jobs" not in guest_names
    assert "admin_list_pending_jobs" not in seeker_names
    assert "admin_propose_update_deadline" not in seeker_names
    assert "admin_list_pending_jobs" in admin_names
    assert "admin_propose_update_deadline" in admin_names
    assert "confirm_pending_action" in admin_names


@pytest.mark.asyncio
async def test_admin_voice_rbac_and_two_step_voice_confirmation() -> None:
    await engine.dispose()
    admin_email = f"vadmin_{uuid4().hex[:8]}@example.com"
    seeker_email = f"vseeker_{uuid4().hex[:8]}@example.com"
    session_ids: list[UUID] = []

    async with AsyncSessionLocal() as db:
        await seed_database(db)
        job = await db.scalar(
            select(Job).where(Job.slug == "junior-java-developer-fresher-hyderabad")
        )
        assert job is not None
        original_deadline = job.closing_date
        target_slug = job.slug

        admin_user = User(
            email=admin_email,
            full_name="Voice Admin",
            password_hash=hash_password("AdminPass123!"),
            role="admin",
            is_active=True,
        )
        seeker_user = User(
            email=seeker_email,
            full_name="Voice Seeker",
            password_hash=hash_password("SeekerPass123!"),
            role="seeker",
            is_active=True,
        )
        db.add_all([admin_user, seeker_user])
        await db.commit()
        admin_id = admin_user.id

    transport = ASGITransport(app=app)
    try:
        async with (
            AsyncClient(transport=transport, base_url="http://test") as guest,
            AsyncClient(transport=transport, base_url="http://test") as seeker,
            AsyncClient(transport=transport, base_url="http://test") as admin,
        ):
            # Guest blocked from admin voice tool.
            g_sess = (await guest.post("/api/v1/voice/sessions")).json()["session_id"]
            session_ids.append(UUID(g_sess))
            g_call = await guest.post(
                f"/api/v1/voice/sessions/{g_sess}/tools/admin_list_pending_jobs",
                json={"arguments": {}, "generation_id": 0},
            )
            assert g_call.status_code == 200
            assert g_call.json()["status"] == "forbidden"

            # Seeker blocked from admin voice mutation proposal.
            await seeker.post(
                "/api/v1/auth/login",
                json={"email": seeker_email, "password": "SeekerPass123!"},
            )
            s_sess = (await seeker.post("/api/v1/voice/sessions")).json()["session_id"]
            session_ids.append(UUID(s_sess))
            s_call = await seeker.post(
                f"/api/v1/voice/sessions/{s_sess}/tools/admin_propose_update_deadline",
                json={
                    "arguments": {"job_ref": target_slug, "closing_date": "2027-01-15"},
                    "generation_id": 0,
                },
            )
            assert s_call.status_code == 200
            assert s_call.json()["status"] == "forbidden"

            # Admin signs in and opens voice session with role == 'admin'.
            await admin.post(
                "/api/v1/auth/login",
                json={"email": admin_email, "password": "AdminPass123!"},
            )
            a_res = await admin.post("/api/v1/voice/sessions")
            assert a_res.json()["role"] == "admin"
            a_sess = a_res.json()["session_id"]
            session_ids.append(UUID(a_sess))

            # Read-only admin voice tools succeed.
            pend = await admin.post(
                f"/api/v1/voice/sessions/{a_sess}/tools/admin_list_pending_jobs",
                json={"arguments": {}, "generation_id": 0},
            )
            assert pend.json()["status"] == "completed"
            assert pend.json()["data"]["count"] >= 1

            exp = await admin.post(
                f"/api/v1/voice/sessions/{a_sess}/tools/admin_list_expiring_jobs",
                json={"arguments": {"days": 1}, "generation_id": 0},
            )
            assert exp.json()["status"] == "completed"

            stats = await admin.post(
                f"/api/v1/voice/sessions/{a_sess}/tools/admin_get_traffic_stats",
                json={"arguments": {}, "generation_id": 0},
            )
            assert stats.json()["status"] == "completed"

            rep = await admin.post(
                f"/api/v1/voice/sessions/{a_sess}/tools/admin_generate_weekly_report",
                json={"arguments": {}, "generation_id": 0},
            )
            assert rep.json()["status"] == "completed"

            # Mutating tool creates pending confirmation — DB closing_date MUST NOT change yet.
            proposed_date = (date.today() + timedelta(days=30)).isoformat()
            prop = await admin.post(
                f"/api/v1/voice/sessions/{a_sess}/tools/admin_propose_update_deadline",
                json={
                    "arguments": {"job_ref": target_slug, "closing_date": proposed_date},
                    "generation_id": 0,
                },
            )
            assert prop.json()["status"] == "completed"
            conf_id = prop.json()["data"]["confirmation_id"]
            assert any(c["type"] == "ui.request_confirmation" for c in prop.json()["ui_commands"])

            before_check = (await guest.get(f"/api/v1/jobs/{target_slug}")).json()["closing_date"]
            assert before_check == (original_deadline.isoformat() if original_deadline else None)

            # Explicit confirmation commits atomically + logs voice_confirmed.
            conf_res = await admin.post(
                f"/api/v1/voice/sessions/{a_sess}/tools/confirm_pending_action",
                json={"arguments": {"confirmation_id": conf_id, "confirmed": True}, "generation_id": 0},
            )
            assert conf_res.json()["status"] == "completed"
            after_check = (await guest.get(f"/api/v1/jobs/{target_slug}")).json()["closing_date"]
            assert after_check == proposed_date
    finally:
        async with AsyncSessionLocal() as db:
            # Restore original deadline on seeded job.
            job = await db.scalar(select(Job).where(Job.slug == target_slug))
            if job:
                job.closing_date = original_deadline
            await db.execute(delete(AuditLog).where(AuditLog.actor_id == admin_id))
            await db.execute(
                delete(PendingConfirmation).where(PendingConfirmation.requested_by == admin_id)
            )
            await db.execute(
                delete(GeneratedReport).where(GeneratedReport.requested_by == admin_id)
            )
            if session_ids:
                await db.execute(delete(VoiceSession).where(VoiceSession.id.in_(session_ids)))
            await db.execute(delete(User).where(User.email.in_([admin_email, seeker_email])))
            await db.commit()
        await engine.dispose()
