from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from app.auth.security import hash_password
from app.db.models import AuditLog, JobApplication, User
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app


@pytest.mark.asyncio
async def test_in_portal_application_lifecycle_and_rbac() -> None:
    await engine.dispose()
    seeker_email = f"app_seeker_{uuid4().hex[:8]}@example.com"
    admin_email = f"app_admin_{uuid4().hex[:8]}@example.com"
    target_slug = "junior-java-developer-fresher-hyderabad"

    async with AsyncSessionLocal() as db:
        await seed_database(db)
        admin_user = User(
            email=admin_email,
            full_name="App Admin",
            password_hash=hash_password("AdminPass123!"),
            role="admin",
            is_active=True,
        )
        db.add(admin_user)
        await db.commit()
        admin_id = admin_user.id

    transport = ASGITransport(app=app)
    try:
        async with (
            AsyncClient(transport=transport, base_url="http://test") as guest,
            AsyncClient(transport=transport, base_url="http://test") as seeker,
            AsyncClient(transport=transport, base_url="http://test") as admin,
        ):
            # Guest blocked from applying.
            guest_res = await guest.post(
                "/api/v1/applications",
                json={
                    "job_slug": target_slug,
                    "full_name": "Guest",
                    "email": seeker_email,
                    "confirmed": True,
                },
            )
            assert guest_res.status_code == 401

            # Seeker registers.
            assert (
                await seeker.post(
                    "/api/v1/auth/register",
                    json={"full_name": "Ananya Rao", "email": seeker_email, "password": "Password123!"},
                )
            ).status_code == 201

            # Unconfirmed submission rejected (400).
            unconf = await seeker.post(
                "/api/v1/applications",
                json={
                    "job_slug": target_slug,
                    "full_name": "Ananya Rao",
                    "email": seeker_email,
                    "confirmed": False,
                },
            )
            assert unconf.status_code == 400

            # Confirmed submission succeeds (201).
            sub = await seeker.post(
                "/api/v1/applications",
                json={
                    "job_slug": target_slug,
                    "full_name": "Ananya Rao",
                    "email": seeker_email,
                    "phone": "+919876543210",
                    "resume_url": "https://example.org/ananya-resume.pdf",
                    "cover_note": "Strong Java and SQL projects.",
                    "confirmed": True,
                },
            )
            assert sub.status_code == 201
            app_id = sub.json()["id"]
            assert sub.json()["status"] == "submitted"

            # Duplicate apply blocked (409).
            dup = await seeker.post(
                "/api/v1/applications",
                json={
                    "job_slug": target_slug,
                    "full_name": "Ananya Rao",
                    "email": seeker_email,
                    "confirmed": True,
                },
            )
            assert dup.status_code == 409

            # Seeker sees own application; blocked from admin queue (403).
            mine = await seeker.get("/api/v1/applications/me")
            assert mine.status_code == 200
            assert len(mine.json()) == 1
            assert (await seeker.get("/api/v1/admin/applications")).status_code == 403

            # Admin reviews and shortlists application.
            await admin.post(
                "/api/v1/auth/login",
                json={"email": admin_email, "password": "AdminPass123!"},
            )
            all_apps = await admin.get("/api/v1/admin/applications")
            assert all_apps.status_code == 200
            assert any(a["id"] == app_id for a in all_apps.json())

            upd = await admin.patch(
                f"/api/v1/admin/applications/{app_id}/status",
                json={"status": "shortlisted"},
            )
            assert upd.status_code == 200
            assert upd.json()["status"] == "shortlisted"
    finally:
        async with AsyncSessionLocal() as db:
            await db.execute(delete(JobApplication).where(JobApplication.email == seeker_email))
            await db.execute(delete(AuditLog).where(AuditLog.actor_id == admin_id))
            await db.execute(delete(User).where(User.email.in_([seeker_email, admin_email])))
            await db.commit()
        await engine.dispose()
