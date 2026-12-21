import hashlib
import json
import math
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.redis import get_redis_client
from app.db.models import Article, Category, ExamGuide, Job
from app.schemas.public import (
    ArticleDetailOut,
    ArticleSection,
    ArticleSummaryOut,
    CategoryOut,
    ExamGuideOut,
    JobDetailOut,
    JobSummaryOut,
    PaginatedJobsOut,
    SitemapDataOut,
    SitemapItem,
)

CACHE_TTL_SECONDS = 60


def to_job_summary(job: Job) -> JobSummaryOut:
    return JobSummaryOut(
        id=job.id,
        slug=job.slug,
        title=job.title,
        company_name=job.company_name,
        category_slug=job.category.slug,
        category_name=job.category.name,
        sector=job.sector,
        work_mode=job.work_mode,
        employment_type=job.employment_type,
        location_city=job.location_city,
        location_state=job.location_state,
        location_country=job.location_country,
        salary_min_lpa=job.salary_min_lpa,
        salary_max_lpa=job.salary_max_lpa,
        salary_display=job.salary_display,
        exp_min_years=job.exp_min_years,
        exp_max_years=job.exp_max_years,
        qualification_tags=list(job.qualification_tags or []),
        eligibility_summary=job.eligibility_summary,
        posted_date=job.posted_date,
        closing_date=job.closing_date,
        status=job.status,
    )


def build_job_json_ld(job: Job) -> dict:
    payload: dict = {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": job.title,
        "description": f"{job.eligibility_summary}\n\n{job.description_md}",
        "datePosted": job.posted_date.isoformat(),
        "employmentType": job.employment_type.upper(),
        "hiringOrganization": {
            "@type": "Organization",
            "name": job.company_name,
        },
        "jobLocation": {
            "@type": "Place",
            "address": {
                "@type": "PostalAddress",
                "addressLocality": job.location_city,
                "addressRegion": job.location_state,
                "addressCountry": job.location_country,
            },
        },
    }
    if job.closing_date is not None:
        payload["validThrough"] = job.closing_date.isoformat()
    if job.work_mode == "remote":
        payload["jobLocationType"] = "TELECOMMUTE"
    return payload


def to_job_detail(job: Job) -> JobDetailOut:
    base = to_job_summary(job)
    return JobDetailOut(
        **base.model_dump(),
        description_md=job.description_md,
        responsibilities=list(job.responsibilities or []),
        how_to_apply_md=job.how_to_apply_md,
        official_notification_url=job.official_notification_url,
        apply_url=job.apply_url,
        json_ld=build_job_json_ld(job),
    )


def apply_job_filters(
    stmt: Select,
    *,
    q: str | None = None,
    category: str | None = None,
    sector: str | None = None,
    work_mode: str | None = None,
    location: str | None = None,
    salary_min_lpa: Decimal | None = None,
    exp_max_years: Decimal | None = None,
    freshers_only: bool = False,
    qualification: str | None = None,
    closing_within_days: int | None = None,
    today: date | None = None,
) -> Select:
    """Reusable SQLAlchemy filter builder used by both REST endpoints and voice tools."""
    conditions = [Job.status == "published"]

    if sector in ("government", "private"):
        conditions.append(Job.sector == sector)

    if category and category != "all":
        if category in ("government", "private"):
            conditions.append(Job.sector == category)
        else:
            conditions.append(Category.slug == category)

    if work_mode in ("onsite", "remote", "hybrid"):
        conditions.append(Job.work_mode == work_mode)

    if location and location.strip():
        loc_pattern = f"%{location.strip()}%"
        conditions.append(
            or_(
                Job.location_city.ilike(loc_pattern),
                Job.location_state.ilike(loc_pattern),
                Job.location_country.ilike(loc_pattern),
            )
        )

    if salary_min_lpa is not None:
        # Honest filtering: never match jobs whose salary is undisclosed (NULL).
        conditions.append(Job.salary_max_lpa.is_not(None))
        conditions.append(Job.salary_max_lpa >= salary_min_lpa)

    if freshers_only:
        conditions.append(Job.exp_min_years == Decimal("0.0"))
    elif exp_max_years is not None:
        conditions.append(Job.exp_min_years <= exp_max_years)

    if qualification and qualification.strip():
        qual_pattern = f"%{qualification.strip()}%"
        conditions.append(
            or_(
                Job.eligibility_summary.ilike(qual_pattern),
                func.array_to_string(Job.qualification_tags, " ").ilike(qual_pattern),
            )
        )

    if closing_within_days is not None and closing_within_days >= 0:
        ref = today or date.today()
        conditions.append(Job.closing_date.is_not(None))
        conditions.append(Job.closing_date >= ref)
        conditions.append(Job.closing_date <= ref + timedelta(days=closing_within_days))

    if q and q.strip():
        cleaned = q.strip()
        ts_query = func.plainto_tsquery("english", cleaned)
        like_pattern = f"%{cleaned}%"
        conditions.append(
            or_(
                Job.search_tsv.op("@@")(ts_query),
                Job.title.ilike(like_pattern),
                func.similarity(Job.title, cleaned) >= 0.25,
            )
        )

    return stmt.where(and_(*conditions))


async def search_published_jobs(
    session: AsyncSession,
    *,
    q: str | None = None,
    category: str | None = None,
    sector: str | None = None,
    work_mode: str | None = None,
    location: str | None = None,
    salary_min_lpa: Decimal | None = None,
    exp_max_years: Decimal | None = None,
    freshers_only: bool = False,
    qualification: str | None = None,
    closing_within_days: int | None = None,
    sort: str = "latest",
    page: int = 1,
    limit: int = 12,
    use_cache: bool = True,
) -> PaginatedJobsOut:
    cache_key = None
    if use_cache:
        raw_key = json.dumps(
            {
                "q": q,
                "category": category,
                "sector": sector,
                "work_mode": work_mode,
                "location": location,
                "salary_min_lpa": str(salary_min_lpa) if salary_min_lpa is not None else None,
                "exp_max_years": str(exp_max_years) if exp_max_years is not None else None,
                "freshers_only": freshers_only,
                "qualification": qualification,
                "closing_within_days": closing_within_days,
                "sort": sort,
                "page": page,
                "limit": limit,
            },
            sort_keys=True,
        )
        cache_key = f"cache:jobs:{hashlib.sha256(raw_key.encode()).hexdigest()[:24]}"
        try:
            cached = await get_redis_client().get(cache_key)
            if cached:
                return PaginatedJobsOut.model_validate_json(cached)
        except Exception:
            pass

    base_stmt = select(Job).join(Category, Job.category_id == Category.id)
    filtered = apply_job_filters(
        base_stmt,
        q=q,
        category=category,
        sector=sector,
        work_mode=work_mode,
        location=location,
        salary_min_lpa=salary_min_lpa,
        exp_max_years=exp_max_years,
        freshers_only=freshers_only,
        qualification=qualification,
        closing_within_days=closing_within_days,
    )

    count_stmt = select(func.count()).select_from(filtered.subquery())
    total = int((await session.scalar(count_stmt)) or 0)

    data_stmt = filtered.options(selectinload(Job.category))
    if sort == "closing_soon":
        data_stmt = data_stmt.order_by(Job.closing_date.asc().nulls_last(), Job.posted_date.desc())
    elif sort == "salary_desc":
        data_stmt = data_stmt.order_by(Job.salary_max_lpa.desc().nulls_last(), Job.posted_date.desc())
    else:
        data_stmt = data_stmt.order_by(Job.posted_date.desc(), Job.created_at.desc())

    offset = (page - 1) * limit
    rows = (await session.scalars(data_stmt.offset(offset).limit(limit))).all()

    result = PaginatedJobsOut(
        items=[to_job_summary(row) for row in rows],
        total=total,
        page=page,
        limit=limit,
        total_pages=max(1, math.ceil(total / limit)) if total > 0 else 0,
    )

    if cache_key:
        try:
            await get_redis_client().setex(cache_key, CACHE_TTL_SECONDS, result.model_dump_json())
        except Exception:
            pass

    return result


async def get_published_job_by_slug(session: AsyncSession, slug: str) -> JobDetailOut | None:
    stmt = (
        select(Job)
        .options(selectinload(Job.category))
        .where(Job.slug == slug, Job.status == "published")
    )
    job = await session.scalar(stmt)
    return to_job_detail(job) if job else None


async def compare_published_jobs(session: AsyncSession, job_ids: list[UUID]) -> list[JobDetailOut]:
    stmt = (
        select(Job)
        .options(selectinload(Job.category))
        .where(Job.id.in_(job_ids), Job.status == "published")
    )
    jobs = (await session.scalars(stmt)).all()
    by_id = {job.id: to_job_detail(job) for job in jobs}
    return [by_id[jid] for jid in job_ids if jid in by_id]


async def list_active_categories(session: AsyncSession) -> list[CategoryOut]:
    stmt = (
        select(
            Category,
            func.count(Job.id).filter(Job.status == "published").label("published_count"),
        )
        .outerjoin(Job, Job.category_id == Category.id)
        .where(Category.is_active.is_(True))
        .group_by(Category.id)
        .order_by(Category.display_order.asc(), Category.name.asc())
    )
    rows = (await session.execute(stmt)).all()
    return [
        CategoryOut(
            id=cat.id,
            slug=cat.slug,
            name=cat.name,
            description=cat.description,
            published_count=int(count or 0),
        )
        for cat, count in rows
    ]


async def list_published_articles(
    session: AsyncSession, *, topic: str | None = None, limit: int = 20, offset: int = 0
) -> list[ArticleSummaryOut]:
    stmt = select(Article).where(Article.status == "published")
    if topic:
        stmt = stmt.where(Article.topic == topic)
    stmt = stmt.order_by(Article.published_at.desc().nulls_last()).offset(offset).limit(limit)
    rows = (await session.scalars(stmt)).all()
    return [
        ArticleSummaryOut(
            id=a.id,
            slug=a.slug,
            title=a.title,
            topic=a.topic,
            topic_label=a.topic_label,
            excerpt=a.excerpt,
            read_time_minutes=a.read_time_minutes,
            author_name=a.author_name,
            published_at=a.published_at,
        )
        for a in rows
    ]


async def get_published_article(session: AsyncSession, slug: str) -> ArticleDetailOut | None:
    article = await session.scalar(
        select(Article).where(Article.slug == slug, Article.status == "published")
    )
    if not article:
        return None
    return ArticleDetailOut(
        id=article.id,
        slug=article.slug,
        title=article.title,
        topic=article.topic,
        topic_label=article.topic_label,
        excerpt=article.excerpt,
        read_time_minutes=article.read_time_minutes,
        author_name=article.author_name,
        published_at=article.published_at,
        sections=[ArticleSection(**s) for s in (article.sections_json or [])],
        key_takeaways=list(article.key_takeaways or []),
        meta_description=article.meta_description,
    )


async def list_published_exams(session: AsyncSession, *, limit: int = 20) -> list[ExamGuideOut]:
    stmt = (
        select(ExamGuide)
        .where(ExamGuide.status == "published")
        .order_by(ExamGuide.closing_date.asc().nulls_last(), ExamGuide.published_at.desc())
        .limit(limit)
    )
    rows = (await session.scalars(stmt)).all()
    return [_to_exam_out(e) for e in rows]


async def get_published_exam(session: AsyncSession, slug: str) -> ExamGuideOut | None:
    exam = await session.scalar(
        select(ExamGuide).where(ExamGuide.slug == slug, ExamGuide.status == "published")
    )
    return _to_exam_out(exam) if exam else None


def _to_exam_out(e: ExamGuide) -> ExamGuideOut:
    return ExamGuideOut(
        id=e.id,
        slug=e.slug,
        title=e.title,
        conducting_body=e.conducting_body,
        category=e.category,
        eligibility_text=e.eligibility_text,
        notification_date=e.notification_date,
        exam_date=e.exam_date,
        closing_date=e.closing_date,
        official_url=e.official_url,
        summary=e.summary,
        highlights=list(e.highlights or []),
        prep_steps=list(e.prep_steps or []),
    )


async def fetch_sitemap_data(session: AsyncSession) -> SitemapDataOut:
    jobs = (
        await session.execute(
            select(Job.slug, Job.updated_at).where(Job.status == "published")
        )
    ).all()
    articles = (
        await session.execute(
            select(Article.slug, Article.updated_at).where(Article.status == "published")
        )
    ).all()
    exams = (
        await session.execute(
            select(ExamGuide.slug, ExamGuide.updated_at).where(ExamGuide.status == "published")
        )
    ).all()
    return SitemapDataOut(
        jobs=[SitemapItem(slug=s, lastmod=u) for s, u in jobs],
        articles=[SitemapItem(slug=s, lastmod=u) for s, u in articles],
        exams=[SitemapItem(slug=s, lastmod=u) for s, u in exams],
    )
