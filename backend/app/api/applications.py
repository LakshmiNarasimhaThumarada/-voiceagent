from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import require_admin, require_seeker_or_admin
from app.confirmations.service import record_audit_log
from app.db.models import Job, JobApplication, User
from app.db.session import get_db
from app.schemas.applications import (
    ApplicationCreateIn,
    ApplicationOut,
    ApplicationStatusUpdateIn,
)

router = APIRouter(tags=["applications"])


def _to_out(app_row: JobApplication, job: Job) -> ApplicationOut:
    return ApplicationOut(
        id=app_row.id,
        job_id=job.id,
        job_slug=job.slug,
        job_title=job.title,
        company_name=job.company_name,
        full_name=app_row.full_name,
        email=app_row.email,
        phone=app_row.phone,
        resume_url=app_row.resume_url,
        cover_note=app_row.cover_note,
        status=app_row.status,
        applied_at=app_row.applied_at,
        updated_at=app_row.updated_at,
    )


@router.post(
    "/applications",
    response_model=ApplicationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a confirmed in-portal job application",
)
async def submit_application(
    payload: ApplicationCreateIn,
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> ApplicationOut:
    if not payload.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please confirm that your application details are accurate before submitting.",
        )

    job = await db.scalar(
        select(Job).where(Job.slug == payload.job_slug, Job.status == "published")
    )
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published job not found.",
        )

    existing = await db.scalar(
        select(JobApplication).where(
            JobApplication.user_id == user.id,
            JobApplication.job_id == job.id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already applied for this job.",
        )

    row = JobApplication(
        user_id=user.id,
        job_id=job.id,
        full_name=payload.full_name.strip(),
        email=str(payload.email).lower().strip(),
        phone=payload.phone.strip() if payload.phone else None,
        resume_url=payload.resume_url,
        cover_note=payload.cover_note.strip() if payload.cover_note else None,
        status="submitted",
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _to_out(row, job)


@router.get(
    "/applications/me",
    response_model=list[ApplicationOut],
    summary="List the logged-in user's submitted applications",
)
async def list_my_applications(
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[ApplicationOut]:
    stmt = (
        select(JobApplication, Job)
        .join(Job, JobApplication.job_id == Job.id)
        .where(JobApplication.user_id == user.id)
        .order_by(JobApplication.applied_at.desc())
    )
    rows = (await db.execute(stmt)).all()
    return [_to_out(app_row, job) for app_row, job in rows]


@router.get(
    "/admin/applications",
    response_model=list[ApplicationOut],
    summary="List all submitted job applications (admin only)",
)
async def admin_list_applications(
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[ApplicationOut]:
    stmt = (
        select(JobApplication, Job)
        .join(Job, JobApplication.job_id == Job.id)
        .order_by(JobApplication.applied_at.desc())
        .limit(200)
    )
    rows = (await db.execute(stmt)).all()
    return [_to_out(app_row, job) for app_row, job in rows]


@router.patch(
    "/admin/applications/{application_id}/status",
    response_model=ApplicationOut,
    summary="Update application status (admin only)",
)
async def admin_update_application_status(
    application_id: UUID,
    payload: ApplicationStatusUpdateIn,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ApplicationOut:
    pair = (
        await db.execute(
            select(JobApplication, Job)
            .join(Job, JobApplication.job_id == Job.id)
            .where(JobApplication.id == application_id)
        )
    ).first()
    if pair is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    row, job = pair
    prev = row.status
    row.status = payload.status
    row.updated_at = datetime.now(UTC)
    await record_audit_log(
        db,
        actor=admin,
        action="application.status_updated",
        entity_type="job_application",
        entity_id=row.id,
        source="rest",
        diff_json={"before": {"status": prev}, "after": {"status": payload.status}},
    )
    await db.commit()
    await db.refresh(row)
    return _to_out(row, job)
