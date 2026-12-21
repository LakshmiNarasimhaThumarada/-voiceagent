from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from app.auth.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.db.models import Job, User
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app


def test_argon2_hash_and_jwt_roundtrip() -> None:
    hashed = hash_password("SuperSecret123!")
    assert hashed != "SuperSecret123!"
    assert verify_password("SuperSecret123!", hashed) is True
    assert verify_password("WrongPassword", hashed) is False

    uid = uuid4()
    token = create_access_token(user_id=uid, role="seeker")
    payload = decode_access_token(token)
    assert payload is not None
    assert payload["sub"] == str(uid)
    assert payload["role"] == "seeker"
    assert decode_access_token("invalid.token.value") is None


@pytest.mark.asyncio
async def test_auth_flow_and_cross_user_isolation() -> None:
    await engine.dispose()
    email_a = f"seeker_a_{uuid4().hex[:8]}@example.com"
    email_b = f"seeker_b_{uuid4().hex[:8]}@example.com"

    async with AsyncSessionLocal() as session:
        await seed_database(session)
        job = await session.scalar(
            select(Job).where(Job.slug == "junior-java-developer-fresher-hyderabad")
        )
        assert job is not None
        job_id = str(job.id)

    transport = ASGITransport(app=app)
    try:
        async with (
            AsyncClient(transport=transport, base_url="http://test") as anon,
            AsyncClient(transport=transport, base_url="http://test") as client_a,
            AsyncClient(transport=transport, base_url="http://test") as client_b,
        ):
            # Guests are blocked from private seeker endpoints.
            assert (await anon.get("/api/v1/auth/me")).status_code == 401
            assert (await anon.get("/api/v1/seeker/saved-jobs")).status_code == 401

            # Register User A (even passing role="admin" must be ignored -> role="seeker").
            reg_a = await client_a.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Seeker Alpha",
                    "email": email_a,
                    "password": "Password123!",
                    "role": "admin",
                },
            )
            assert reg_a.status_code == 201
            assert reg_a.json()["role"] == "seeker"
            assert "vp_access_token" in client_a.cookies

            # Wrong password rejected.
            bad_login = await anon.post(
                "/api/v1/auth/login",
                json={"email": email_a, "password": "WrongPassword!"},
            )
            assert bad_login.status_code == 401

            # Register User B.
            reg_b = await client_b.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Seeker Beta",
                    "email": email_b,
                    "password": "Password123!",
                },
            )
            assert reg_b.status_code == 201

            # User A saves a job, updates profile, and tracks an apply click.
            assert (await client_a.post(f"/api/v1/seeker/saved-jobs/{job_id}")).status_code == 201
            prof_a = await client_a.put(
                "/api/v1/seeker/profile",
                json={
                    "education_level": "B.Tech CS",
                    "experience_years": 0,
                    "skills": ["Java", "SQL"],
                    "preferred_location": "Hyderabad",
                    "preferred_work_mode": "remote",
                    "min_salary_lpa": 5,
                    "wants_government": False,
                },
            )
            assert prof_a.status_code == 200
            ev_res = await client_a.post(
                f"/api/v1/jobs/{job_id}/events",
                json={"event_type": "apply_clicked"},
            )
            assert ev_res.status_code == 201

            # User A sees own data; User B sees ZERO of User A's saved jobs or history.
            saved_a = (await client_a.get("/api/v1/seeker/saved-jobs")).json()
            saved_b = (await client_b.get("/api/v1/seeker/saved-jobs")).json()
            assert len(saved_a) == 1
            assert len(saved_b) == 0

            hist_a = (await client_a.get("/api/v1/seeker/history")).json()
            hist_b = (await client_b.get("/api/v1/seeker/history")).json()
            assert len(hist_a["events"]) == 1
            assert len(hist_b["events"]) == 0
    finally:
        async with AsyncSessionLocal() as session:
            await session.execute(delete(User).where(User.email.in_([email_a, email_b])))
            await session.commit()
        await engine.dispose()
