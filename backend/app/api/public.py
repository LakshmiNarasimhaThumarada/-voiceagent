from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import get_current_user
from app.core.redis import get_redis_client
from app.db.models import ContactMessage, User
from app.db.session import get_db
from app.schemas.public import (
    ArticleDetailOut,
    ArticleSummaryOut,
    CategoryOut,
    ContactCreateIn,
    ContactCreateOut,
    ExamGuideOut,
    JobDetailOut,
    PaginatedJobsOut,
    SitemapDataOut,
)
from app.services.public_jobs import (
    compare_published_jobs,
    fetch_sitemap_data,
    get_published_article,
    get_published_exam,
    get_published_job_by_slug,
    list_active_categories,
    list_published_articles,
    list_published_exams,
    search_published_jobs,
)

router = APIRouter(tags=["public"])


@router.get("/jobs", response_model=PaginatedJobsOut, summary="Search published jobs")
async def list_jobs(
    q: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=80),
    sector: str | None = Query(default=None, pattern="^(government|private)$"),
    work_mode: str | None = Query(default=None, pattern="^(onsite|remote|hybrid)$"),
    location: str | None = Query(default=None, max_length=120),
    salary_min_lpa: Decimal | None = Query(default=None, ge=0),
    exp_max_years: Decimal | None = Query(default=None, ge=0),
    freshers_only: bool = Query(default=False),
    qualification: str | None = Query(default=None, max_length=100),
    closing_within_days: int | None = Query(default=None, ge=0, le=365),
    sort: str = Query(default="latest", pattern="^(latest|closing_soon|salary_desc)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=12, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> PaginatedJobsOut:
    return await search_published_jobs(
        db,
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
        sort=sort,
        page=page,
        limit=limit,
    )


@router.get("/jobs/compare", response_model=list[JobDetailOut], summary="Compare 2-3 published jobs")
async def compare_jobs(
    ids: str = Query(description="Comma-separated list of 2 or 3 job UUIDs"),
    db: AsyncSession = Depends(get_db),
) -> list[JobDetailOut]:
    raw_ids = [part.strip() for part in ids.split(",") if part.strip()]
    if not (2 <= len(raw_ids) <= 3):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide between 2 and 3 job IDs to compare.",
        )
    try:
        parsed_ids = [UUID(part) for part in raw_ids]
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All job IDs must be valid UUIDs.",
        ) from exc

    return await compare_published_jobs(db, parsed_ids)


@router.get(
    "/jobs/{slug}",
    response_model=JobDetailOut,
    summary="Get published job details (login required)",
)
async def get_job(
    slug: str,
    _user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobDetailOut:
    job = await get_published_job_by_slug(db, slug)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    return job


@router.get("/categories", response_model=list[CategoryOut], summary="List active categories")
async def get_categories(db: AsyncSession = Depends(get_db)) -> list[CategoryOut]:
    return await list_active_categories(db)


@router.get("/articles", response_model=list[ArticleSummaryOut], summary="List career articles")
async def get_articles(
    topic: str | None = Query(default=None, max_length=40),
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> list[ArticleSummaryOut]:
    return await list_published_articles(db, topic=topic, limit=limit, offset=offset)


@router.get("/articles/{slug}", response_model=ArticleDetailOut, summary="Get article details")
async def get_article(slug: str, db: AsyncSession = Depends(get_db)) -> ArticleDetailOut:
    article = await get_published_article(db, slug)
    if article is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found.")
    return article


@router.get("/exams", response_model=list[ExamGuideOut], summary="List published exam guides")
async def get_exams(
    limit: int = Query(default=20, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> list[ExamGuideOut]:
    return await list_published_exams(db, limit=limit)


@router.get("/exams/{slug}", response_model=ExamGuideOut, summary="Get exam guide details")
async def get_exam(slug: str, db: AsyncSession = Depends(get_db)) -> ExamGuideOut:
    exam = await get_published_exam(db, slug)
    if exam is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam guide not found.")
    return exam


@router.post(
    "/contact",
    response_model=ContactCreateOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit contact form message",
)
async def submit_contact(
    payload: ContactCreateIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ContactCreateOut:
    client_ip = request.client.host if request.client else "unknown"
    try:
        redis = get_redis_client()
        rl_key = f"rl:contact:{client_ip}"
        count = await redis.incr(rl_key)
        if count == 1:
            await redis.expire(rl_key, 60)
        if count > 10:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many messages. Please try again in a minute.",
            )
    except HTTPException:
        raise
    except Exception:
        pass

    record = ContactMessage(
        full_name=payload.full_name.strip(),
        email=str(payload.email).lower(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)

    return ContactCreateOut(
        id=record.id,
        status=record.status,
        message="Thank you — your message has been received.",
    )


@router.get("/sitemap-data", response_model=SitemapDataOut, summary="Dynamic sitemap slugs")
async def get_sitemap_data(db: AsyncSession = Depends(get_db)) -> SitemapDataOut:
    return await fetch_sitemap_data(db)
