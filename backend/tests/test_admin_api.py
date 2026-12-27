from datetime import date, timedelta
from uuid import UUID, uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from app.auth.security import hash_password
from app.confirmations.service import create_pending_confirmation
from app.db.models import AuditLog, GeneratedReport, Job, PendingConfirmation, User
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app


@pytest.mark.asyncio
async def test_admin_rbac_lifecycle_and_two_step_confirmation() -> None:
    await engine.dispose()
    admin_email = f"admin_{uuid4().hex[:8]}@example.com"
    seeker_email = f"seeker_{uuid4().hex[:8]}@example.com"
    test_slug = f"phase5-test-job-{uuid4().hex[:8]}"
    created_job_id: str | None = None

    async with AsyncSessionLocal() as session:
        await seed_database(session)
        admin_user = User(
            email=admin_email,
            full_name="Phase5 Admin",
            password_hash=hash_password("AdminPass123!"),
            role="admin",
            is_active=True,
        )
        seeker_user = User(
            email=seeker_email,
            full_name="Phase5 Seeker",
            password_hash=hash_password("SeekerPass123!"),
            role="seeker",
            is_active=True,
        )
        session.add_all([admin_user, seeker_user])
        await session.commit()
        admin_id = admin_user.id

    transport = ASGITransport(app=app)
    try:
        async with (
            AsyncClient(transport=transport, base_url="http://test") as anon,
            AsyncClient(transport=transport, base_url="http://test") as seeker,
            AsyncClient(transport=transport, base_url="http://test") as admin,
        ):
            # Guest gets 401; seeker gets 403 on admin endpoints.
            assert (await anon.get("/api/v1/admin/jobs")).status_code == 401
            assert (
                await seeker.post(
                    "/api/v1/auth/login",
                    json={"email": seeker_email, "password": "SeekerPass123!"},
                )
            ).status_code == 200
            assert (await seeker.get("/api/v1/admin/jobs")).status_code == 403
            assert (await seeker.get("/api/v1/admin/analytics/summary")).status_code == 403

            # Admin signs in.
            assert (
                await admin.post(
                    "/api/v1/auth/login",
                    json={"email": admin_email, "password": "AdminPass123!"},
                )
            ).status_code == 200

            # Reject insecure non-https apply_url.
            bad_url = await admin.post(
                "/api/v1/admin/jobs",
                json={
                    "slug": test_slug,
                    "category_slug": "it-software",
                    "title": "Bad URL Test Job",
                    "company_name": "Acme",
                    "sector": "private",
                    "work_mode": "remote",
                    "location_city": "Hyderabad",
                    "location_state": "Telangana",
                    "eligibility_summary": "Any graduate eligible",
                    "description_md": "Full test job description here.",
                    "how_to_apply_md": "Apply online.",
                    "official_notification_url": "javascript:alert(1)",
                    "apply_url": "http://insecure.example.com",
                },
            )
            assert bad_url.status_code == 422

            # Create draft -> not visible publicly -> publish -> visible publicly.
            initial_deadline = date.today() + timedelta(days=5)
            new_deadline = date.today() + timedelta(days=20)
            create_res = await admin.post(
                "/api/v1/admin/jobs",
                json={
                    "slug": test_slug,
                    "category_slug": "it-software",
                    "title": "Phase 5 Lifecycle Job",
                    "company_name": "VoicePilot Labs",
                    "sector": "private",
                    "work_mode": "remote",
                    "location_city": "Hyderabad",
                    "location_state": "Telangana",
                    "eligibility_summary": "B.Tech or equivalent graduate",
                    "description_md": "Verify complete admin publishing workflow.",
                    "how_to_apply_md": "Apply via official portal.",
                    "official_notification_url": "https://example.org/notif",
                    "apply_url": "https://example.org/apply",
                    "closing_date": initial_deadline.isoformat(),
                    "status": "draft",
                },
            )
            assert create_res.status_code == 201
            created_job_id = create_res.json()["id"]
            assert (await anon.get(f"/api/v1/jobs/{test_slug}")).status_code == 401
            assert (await seeker.get(f"/api/v1/jobs/{test_slug}")).status_code == 404

            pub_res = await admin.post(f"/api/v1/admin/jobs/{created_job_id}/publish")
            assert pub_res.status_code == 200
            assert pub_res.json()["status"] == "published"
            assert (await seeker.get(f"/api/v1/jobs/{test_slug}")).status_code == 200

            # Two-step confirmation: DB must NOT change until approved.
            async with AsyncSessionLocal() as session:
                db_admin = await session.scalar(select(User).where(User.id == admin_id))
                assert db_admin is not None
                conf = await create_pending_confirmation(
                    session,
                    admin=db_admin,
                    action_type="update_deadline",
                    target_entity_type="job",
                    target_entity_id=UUID(created_job_id),
                    before_snapshot={"closing_date": initial_deadline.isoformat()},
                    after_payload={"closing_date": new_deadline.isoformat()},
                    summary_text="Extend test job deadline",
                )
                conf_id = str(conf.id)

            still_old = (await seeker.get(f"/api/v1/jobs/{test_slug}")).json()["closing_date"]
            assert still_old == initial_deadline.isoformat()

            # Seeker cannot approve admin confirmation.
            assert (
                await seeker.post(f"/api/v1/admin/confirmations/{conf_id}/approve")
            ).status_code == 403

            # Admin approves -> deadline updates + audit log recorded with voice_confirmed.
            app_res = await admin.post(f"/api/v1/admin/confirmations/{conf_id}/approve")
            assert app_res.status_code == 200
            assert app_res.json()["status"] == "executed"

            updated = (await seeker.get(f"/api/v1/jobs/{test_slug}")).json()["closing_date"]
            assert updated == new_deadline.isoformat()

            logs = (await admin.get("/api/v1/admin/audit-logs")).json()
            assert any(
                log["source"] == "voice_confirmed" and log["action"] == "job.deadline_updated"
                for log in logs
            )

            # Analytics summary & weekly report.
            assert (await admin.get("/api/v1/admin/analytics/summary")).status_code == 200
            rep_res = await admin.post("/api/v1/admin/reports/weekly")
            assert rep_res.status_code == 201
            assert rep_res.json()["report_type"] == "weekly_jobs"

            # Delete cleanup via admin route.
            assert (await admin.delete(f"/api/v1/admin/jobs/{created_job_id}")).status_code == 204
            created_job_id = None
    finally:
        async with AsyncSessionLocal() as session:
            if created_job_id:
                await session.execute(delete(Job).where(Job.id == UUID(created_job_id)))
            await session.execute(delete(AuditLog).where(AuditLog.actor_id == admin_id))
            await session.execute(
                delete(PendingConfirmation).where(PendingConfirmation.requested_by == admin_id)
            )
            await session.execute(
                delete(GeneratedReport).where(GeneratedReport.requested_by == admin_id)
            )
            await session.execute(delete(User).where(User.email.in_([admin_email, seeker_email])))
            await session.commit()
        await engine.dispose()
