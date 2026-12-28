from datetime import date, timedelta
from decimal import Decimal

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.redis import get_redis_client
from app.db.models import Category, Job
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, engine
from app.main import app
from app.services.public_jobs import apply_job_filters, build_job_json_ld
from sqlalchemy import select


def test_build_job_json_ld_remote_sets_telecommute() -> None:
    cat = Category(slug="it-software", name="IT & Software")
    job = Job(
        category=cat,
        slug="sample-remote-job",
        title="Sample Remote Engineer",
        company_name="Acme Labs",
        sector="private",
        work_mode="remote",
        employment_type="full_time",
        location_city="Hyderabad",
        location_state="Telangana",
        location_country="India",
        exp_min_years=Decimal("0.0"),
        qualification_tags=["Python"],
        eligibility_summary="Freshers eligible",
        description_md="Build APIs",
        responsibilities=["Code"],
        how_to_apply_md="Apply online",
        official_notification_url="https://example.org/notif",
        apply_url="https://example.org/apply",
        posted_date=date(2026, 12, 20),
        closing_date=date(2026, 12, 30),
        status="published",
    )
    data = build_job_json_ld(job)
    assert data["@type"] == "JobPosting"
    assert data["jobLocationType"] == "TELECOMMUTE"
    assert data["validThrough"] == "2026-12-30"


def test_apply_job_filters_salary_excludes_nulls() -> None:
    stmt = select(Job).join(Category, Job.category_id == Category.id)
    filtered = apply_job_filters(stmt, salary_min_lpa=Decimal("5.0"), freshers_only=True)
    sql = str(filtered)
    assert "salary_max_lpa IS NOT NULL" in sql
    assert "salary_max_lpa >=" in sql
    assert "exp_min_years =" in sql
    assert "jobs.status =" in sql


@pytest.mark.asyncio
async def test_public_jobs_api_filters_against_postgres() -> None:
    await engine.dispose()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
        # Keep the seeded government job deadline within 7 days of today so tests never rot.
        govt_job = await session.scalar(
            select(Job).where(Job.slug == "assistant-administrative-officer-state-board-2026")
        )
        if govt_job is not None:
            govt_job.status = "published"
            govt_job.closing_date = date.today() + timedelta(days=3)
            await session.commit()
    try:
        redis = get_redis_client()
        keys = await redis.keys("cache:jobs:*")
        if keys:
            await redis.delete(*keys)
    except Exception:
        pass

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Job detail endpoint requires login (guest receives 401).
        pending_res = await client.get("/api/v1/jobs/qa-automation-engineer-playwright-pending")
        assert pending_res.status_code == 401
        pub_detail_guest = await client.get("/api/v1/jobs/junior-java-developer-fresher-hyderabad")
        assert pub_detail_guest.status_code == 401

        # 2. "Find Java developer jobs for freshers"
        java_res = await client.get("/api/v1/jobs", params={"q": "Java", "freshers_only": "true"})
        assert java_res.status_code == 200
        java_items = java_res.json()["items"]
        assert any(item["slug"] == "junior-java-developer-fresher-hyderabad" for item in java_items)

        # 3. "Show me remote jobs in Hyderabad"
        rem_res = await client.get(
            "/api/v1/jobs", params={"work_mode": "remote", "location": "Hyderabad"}
        )
        assert rem_res.status_code == 200
        assert len(rem_res.json()["items"]) >= 1
        assert all(i["work_mode"] == "remote" for i in rem_res.json()["items"])

        # 4. "Filter jobs with salaries above 5 LPA" (must exclude NULL salary staff nurse)
        sal_res = await client.get("/api/v1/jobs", params={"salary_min_lpa": "5"})
        assert sal_res.status_code == 200
        sal_items = sal_res.json()["items"]
        assert all(
            i["salary_max_lpa"] is not None and float(i["salary_max_lpa"]) >= 5.0
            for i in sal_items
        )
        assert all(
            i["slug"] != "staff-nurse-district-hospital-contract-2026" for i in sal_items
        )

        # 5. "Government jobs closing this week"
        govt_res = await client.get(
            "/api/v1/jobs", params={"sector": "government", "closing_within_days": 7}
        )
        assert govt_res.status_code == 200
        assert len(govt_res.json()["items"]) >= 1
        assert all(i["sector"] == "government" for i in govt_res.json()["items"])

        # 6. Compare endpoint (2 jobs) + validation (1 job -> 400)
        ids = [i["id"] for i in java_items[:1]] + [i["id"] for i in govt_res.json()["items"][:1]]
        if len(ids) == 2:
            cmp_res = await client.get("/api/v1/jobs/compare", params={"ids": ",".join(ids)})
            assert cmp_res.status_code == 200
            assert len(cmp_res.json()) == 2
        bad_cmp = await client.get("/api/v1/jobs/compare", params={"ids": ids[0]})
        assert bad_cmp.status_code == 400

        # 7. Categories, articles, exams, sitemap
        assert (await client.get("/api/v1/categories")).status_code == 200
        assert len((await client.get("/api/v1/articles")).json()) >= 1
        assert len((await client.get("/api/v1/exams")).json()) >= 1
        sitemap = (await client.get("/api/v1/sitemap-data")).json()
        assert len(sitemap["jobs"]) >= 1
        assert all(
            j["slug"] != "qa-automation-engineer-playwright-pending" for j in sitemap["jobs"]
        )
