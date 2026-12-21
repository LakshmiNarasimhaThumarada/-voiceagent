from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth.deps import require_admin
from app.confirmations.service import (
    approve_confirmation,
    record_audit_log,
    reject_confirmation,
)
from app.db.models import (
    Article,
    AuditLog,
    Category,
    ExamGuide,
    GeneratedReport,
    Job,
    PendingConfirmation,
    User,
)
from app.db.session import get_db
from app.schemas.admin import (
    AdminArticleCreateIn,
    AdminExamCreateIn,
    AdminJobCreateIn,
    AdminJobOut,
    AdminJobUpdateIn,
    AdminRejectIn,
    AnalyticsSummaryOut,
    AuditLogOut,
    ConfirmationOut,
    ReportOut,
)
from app.services.admin_reports import generate_weekly_report, get_analytics_summary

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


def _to_admin_job(job: Job) -> AdminJobOut:
    return AdminJobOut(
        id=job.id,
        slug=job.slug,
        title=job.title,
        company_name=job.company_name,
        category_slug=job.category.slug,
        sector=job.sector,
        work_mode=job.work_mode,
        location_city=job.location_city,
        closing_date=job.closing_date,
        status=job.status,
        apply_url=job.apply_url,
        published_at=job.published_at,
        updated_at=job.updated_at,
    )


@router.get("/jobs", response_model=list[AdminJobOut], summary="List jobs across statuses")
async def admin_list_jobs(
    status_filter: str | None = Query(default=None, alias="status"),
    expiring_in_days: int | None = Query(default=None, ge=0, le=90),
    db: AsyncSession = Depends(get_db),
) -> list[AdminJobOut]:
    stmt = select(Job).options(selectinload(Job.category))
    if status_filter:
        stmt = stmt.where(Job.status == status_filter)
    if expiring_in_days is not None:
        today = date.today()
        stmt = stmt.where(
            Job.status == "published",
            Job.closing_date.is_not(None),
            Job.closing_date >= today,
            Job.closing_date <= today + timedelta(days=expiring_in_days),
        )
    stmt = stmt.order_by(Job.updated_at.desc()).limit(100)
    rows = (await db.scalars(stmt)).all()
    return [_to_admin_job(row) for row in rows]


@router.post(
    "/jobs",
    response_model=AdminJobOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create draft or pending job notification",
)
async def admin_create_job(
    payload: AdminJobCreateIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AdminJobOut:
    existing = await db.scalar(select(Job).where(Job.slug == payload.slug))
    if existing is not None:
        raise HTTPException(status_code=409, detail="Job slug already exists.")

    category = await db.scalar(select(Category).where(Category.slug == payload.category_slug))
    if category is None:
        raise HTTPException(status_code=400, detail="Unknown category_slug.")

    job = Job(
        slug=payload.slug,
        category_id=category.id,
        title=payload.title.strip(),
        company_name=payload.company_name.strip(),
        sector=payload.sector,
        work_mode=payload.work_mode,
        employment_type=payload.employment_type,
        location_city=payload.location_city.strip(),
        location_state=payload.location_state.strip(),
        location_country=payload.location_country.strip(),
        salary_min_lpa=payload.salary_min_lpa,
        salary_max_lpa=payload.salary_max_lpa,
        salary_display=payload.salary_display,
        exp_min_years=payload.exp_min_years,
        exp_max_years=payload.exp_max_years,
        qualification_tags=payload.qualification_tags,
        eligibility_summary=payload.eligibility_summary,
        description_md=payload.description_md,
        responsibilities=payload.responsibilities,
        how_to_apply_md=payload.how_to_apply_md,
        official_notification_url=payload.official_notification_url,
        apply_url=payload.apply_url,
        posted_date=payload.posted_date or date.today(),
        closing_date=payload.closing_date,
        status=payload.status,
        created_by=admin.id,
    )
    db.add(job)
    await db.flush()
    await record_audit_log(
        db,
        actor=admin,
        action="job.created",
        entity_type="job",
        entity_id=job.id,
        source="rest",
        diff_json={"slug": job.slug, "status": job.status},
    )
    await db.commit()
    loaded = await db.scalar(select(Job).options(selectinload(Job.category)).where(Job.id == job.id))
    assert loaded is not None
    return _to_admin_job(loaded)


@router.patch("/jobs/{job_id}", response_model=AdminJobOut, summary="Update job fields")
async def admin_update_job(
    job_id: UUID,
    payload: AdminJobUpdateIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AdminJobOut:
    job = await db.scalar(select(Job).options(selectinload(Job.category)).where(Job.id == job_id))
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")

    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        return _to_admin_job(job)

    before = {k: str(getattr(job, k)) for k in changes}
    for key, value in changes.items():
        setattr(job, key, value)
    job.updated_at = datetime.now(UTC)

    await record_audit_log(
        db,
        actor=admin,
        action="job.updated",
        entity_type="job",
        entity_id=job.id,
        source="rest",
        diff_json={"before": before, "after": {k: str(v) for k, v in changes.items()}},
    )
    await db.commit()
    await db.refresh(job)
    return _to_admin_job(job)


@router.post("/jobs/{job_id}/publish", response_model=AdminJobOut, summary="Publish job listing")
async def admin_publish_job(
    job_id: UUID,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AdminJobOut:
    job = await db.scalar(select(Job).options(selectinload(Job.category)).where(Job.id == job_id))
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    now = datetime.now(UTC)
    prev_status = job.status
    job.status = "published"
    job.approved_by = admin.id
    job.published_at = now
    job.updated_at = now
    await record_audit_log(
        db,
        actor=admin,
        action="job.published",
        entity_type="job",
        entity_id=job.id,
        source="rest",
        diff_json={"before": {"status": prev_status}, "after": {"status": "published"}},
    )
    await db.commit()
    await db.refresh(job)
    return _to_admin_job(job)


@router.post("/jobs/{job_id}/reject", response_model=AdminJobOut, summary="Reject pending job")
async def admin_reject_job(
    job_id: UUID,
    payload: AdminRejectIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AdminJobOut:
    job = await db.scalar(select(Job).options(selectinload(Job.category)).where(Job.id == job_id))
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    job.status = "rejected"
    job.updated_at = datetime.now(UTC)
    await record_audit_log(
        db,
        actor=admin,
        action="job.rejected",
        entity_type="job",
        entity_id=job.id,
        source="rest",
        diff_json={"reason": payload.reason},
    )
    await db.commit()
    await db.refresh(job)
    return _to_admin_job(job)


@router.delete("/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete job")
async def admin_delete_job(
    job_id: UUID,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> None:
    job = await db.scalar(select(Job).where(Job.id == job_id))
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    slug = job.slug
    await record_audit_log(
        db,
        actor=admin,
        action="job.deleted",
        entity_type="job",
        entity_id=job_id,
        source="rest",
        diff_json={"slug": slug},
    )
    await db.delete(job)
    await db.commit()


@router.post("/articles", status_code=status.HTTP_201_CREATED, summary="Create career article")
async def admin_create_article(
    payload: AdminArticleCreateIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    now = datetime.now(UTC) if payload.status == "published" else None
    article = Article(
        slug=payload.slug,
        title=payload.title,
        topic=payload.topic,
        topic_label=payload.topic_label,
        excerpt=payload.excerpt,
        sections_json=payload.sections_json,
        key_takeaways=payload.key_takeaways,
        read_time_minutes=payload.read_time_minutes,
        meta_description=payload.meta_description,
        status=payload.status,
        author_id=admin.id,
        published_at=now,
    )
    db.add(article)
    await db.flush()
    await record_audit_log(
        db,
        actor=admin,
        action="article.created",
        entity_type="article",
        entity_id=article.id,
        source="rest",
    )
    await db.commit()
    return {"id": str(article.id), "slug": article.slug, "status": article.status}


@router.post("/exams", status_code=status.HTTP_201_CREATED, summary="Create exam guide")
async def admin_create_exam(
    payload: AdminExamCreateIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    now = datetime.now(UTC) if payload.status == "published" else None
    exam = ExamGuide(
        slug=payload.slug,
        title=payload.title,
        conducting_body=payload.conducting_body,
        category=payload.category,
        eligibility_text=payload.eligibility_text,
        notification_date=payload.notification_date,
        exam_date=payload.exam_date,
        closing_date=payload.closing_date,
        official_url=payload.official_url,
        summary=payload.summary,
        highlights=payload.highlights,
        prep_steps=payload.prep_steps,
        status=payload.status,
        author_id=admin.id,
        published_at=now,
    )
    db.add(exam)
    await db.flush()
    await record_audit_log(
        db,
        actor=admin,
        action="exam.created",
        entity_type="exam_guide",
        entity_id=exam.id,
        source="rest",
    )
    await db.commit()
    return {"id": str(exam.id), "slug": exam.slug, "status": exam.status}


@router.get("/analytics/summary", response_model=AnalyticsSummaryOut)
async def admin_analytics_summary(db: AsyncSession = Depends(get_db)) -> AnalyticsSummaryOut:
    return await get_analytics_summary(db)


@router.post("/reports/weekly", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def admin_create_weekly_report(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ReportOut:
    report = await generate_weekly_report(db, requested_by=admin.id)
    return ReportOut.model_validate(report)


@router.get("/reports", response_model=list[ReportOut])
async def admin_list_reports(db: AsyncSession = Depends(get_db)) -> list[ReportOut]:
    rows = (
        await db.scalars(select(GeneratedReport).order_by(GeneratedReport.created_at.desc()).limit(25))
    ).all()
    return [ReportOut.model_validate(r) for r in rows]


@router.get("/confirmations", response_model=list[ConfirmationOut])
async def admin_list_confirmations(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[ConfirmationOut]:
    rows = (
        await db.scalars(
            select(PendingConfirmation)
            .where(PendingConfirmation.requested_by == admin.id)
            .order_by(PendingConfirmation.created_at.desc())
            .limit(30)
        )
    ).all()
    return [ConfirmationOut.model_validate(r) for r in rows]


@router.post("/confirmations/{confirmation_id}/approve", response_model=ConfirmationOut)
async def admin_approve_confirmation(
    confirmation_id: UUID,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ConfirmationOut:
    row = await approve_confirmation(db, confirmation_id=confirmation_id, admin=admin)
    return ConfirmationOut.model_validate(row)


@router.post("/confirmations/{confirmation_id}/reject", response_model=ConfirmationOut)
async def admin_reject_confirmation(
    confirmation_id: UUID,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ConfirmationOut:
    row = await reject_confirmation(db, confirmation_id=confirmation_id, admin=admin)
    return ConfirmationOut.model_validate(row)


@router.get("/audit-logs", response_model=list[AuditLogOut])
async def admin_list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> list[AuditLogOut]:
    rows = (
        await db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit))
    ).all()
    return [AuditLogOut.model_validate(r) for r in rows]
