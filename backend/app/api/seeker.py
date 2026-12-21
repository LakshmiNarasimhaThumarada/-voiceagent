from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth.deps import get_current_user_optional, require_seeker_or_admin
from app.db.models import (
    ApplicationEvent,
    Job,
    SavedJob,
    SeekerProfile,
    User,
    VoiceSession,
)
from app.db.session import get_db
from app.schemas.auth import (
    HistoryEventOut,
    JobEventIn,
    JobEventOut,
    ProfileOut,
    ProfileUpdateIn,
    SavedJobOut,
    SeekerHistoryOut,
    VoiceSessionSummaryOut,
)
from app.services.public_jobs import to_job_summary

router = APIRouter(tags=["seeker"])


@router.get("/seeker/profile", response_model=ProfileOut, summary="Get job seeker profile")
async def get_profile(
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> ProfileOut:
    profile = await db.scalar(select(SeekerProfile).where(SeekerProfile.user_id == user.id))
    if profile is None:
        profile = SeekerProfile(user_id=user.id)
        db.add(profile)
        await db.commit()
        await db.refresh(profile)
    return ProfileOut(
        user_id=profile.user_id,
        education_level=profile.education_level,
        experience_years=profile.experience_years,
        skills=list(profile.skills or []),
        preferred_location=profile.preferred_location,
        preferred_work_mode=profile.preferred_work_mode,
        min_salary_lpa=profile.min_salary_lpa,
        wants_government=profile.wants_government,
        updated_at=profile.updated_at,
    )


@router.put("/seeker/profile", response_model=ProfileOut, summary="Update job seeker profile")
async def update_profile(
    payload: ProfileUpdateIn,
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> ProfileOut:
    profile = await db.scalar(select(SeekerProfile).where(SeekerProfile.user_id == user.id))
    if profile is None:
        profile = SeekerProfile(user_id=user.id)
        db.add(profile)

    profile.education_level = payload.education_level
    profile.experience_years = payload.experience_years
    profile.skills = [s.strip() for s in payload.skills if s.strip()]
    profile.preferred_location = payload.preferred_location
    profile.preferred_work_mode = payload.preferred_work_mode
    profile.min_salary_lpa = payload.min_salary_lpa
    profile.wants_government = payload.wants_government
    profile.updated_at = datetime.now(UTC)

    await db.commit()
    await db.refresh(profile)
    return ProfileOut(
        user_id=profile.user_id,
        education_level=profile.education_level,
        experience_years=profile.experience_years,
        skills=list(profile.skills or []),
        preferred_location=profile.preferred_location,
        preferred_work_mode=profile.preferred_work_mode,
        min_salary_lpa=profile.min_salary_lpa,
        wants_government=profile.wants_government,
        updated_at=profile.updated_at,
    )


@router.get("/seeker/saved-jobs", response_model=list[SavedJobOut], summary="List saved jobs")
async def list_saved_jobs(
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> list[SavedJobOut]:
    stmt = (
        select(SavedJob, Job)
        .join(Job, SavedJob.job_id == Job.id)
        .options(selectinload(Job.category))
        .where(SavedJob.user_id == user.id)
        .order_by(SavedJob.saved_at.desc())
    )
    rows = (await db.execute(stmt)).all()
    return [SavedJobOut(saved_at=saved.saved_at, job=to_job_summary(job)) for saved, job in rows]


@router.post(
    "/seeker/saved-jobs/{job_id}",
    status_code=status.HTTP_201_CREATED,
    summary="Save a published job (idempotent)",
)
async def save_job(
    job_id: UUID,
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    job = await db.scalar(select(Job).where(Job.id == job_id, Job.status == "published"))
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published job not found.",
        )
    existing = await db.scalar(
        select(SavedJob).where(SavedJob.user_id == user.id, SavedJob.job_id == job_id)
    )
    if existing is None:
        db.add(SavedJob(user_id=user.id, job_id=job_id))
        await db.commit()
    return {"status": "saved", "job_id": str(job_id)}


@router.delete(
    "/seeker/saved-jobs/{job_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a saved job",
)
async def unsave_job(
    job_id: UUID,
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> None:
    await db.execute(
        delete(SavedJob).where(SavedJob.user_id == user.id, SavedJob.job_id == job_id)
    )
    await db.commit()


@router.post(
    "/jobs/{job_id}/events",
    response_model=JobEventOut,
    status_code=status.HTTP_201_CREATED,
    summary="Track job view or official apply click",
)
async def track_job_event(
    job_id: UUID,
    payload: JobEventIn,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> JobEventOut:
    job = await db.scalar(select(Job).where(Job.id == job_id, Job.status == "published"))
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published job not found.",
        )
    event = ApplicationEvent(
        user_id=user.id if user else None,
        job_id=job_id,
        event_type=payload.event_type,
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)
    return JobEventOut(
        id=event.id,
        job_id=event.job_id,
        event_type=event.event_type,
        created_at=event.created_at,
    )


@router.get("/seeker/history", response_model=SeekerHistoryOut, summary="Recent activity & voice history")
async def get_history(
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> SeekerHistoryOut:
    ev_stmt = (
        select(ApplicationEvent, Job)
        .join(Job, ApplicationEvent.job_id == Job.id)
        .where(ApplicationEvent.user_id == user.id)
        .order_by(ApplicationEvent.created_at.desc())
        .limit(30)
    )
    ev_rows = (await db.execute(ev_stmt)).all()

    sess_stmt = (
        select(VoiceSession)
        .where(VoiceSession.user_id == user.id)
        .order_by(VoiceSession.last_active_at.desc())
        .limit(15)
    )
    sessions = (await db.scalars(sess_stmt)).all()

    return SeekerHistoryOut(
        events=[
            HistoryEventOut(
                id=ev.id,
                job_id=job.id,
                job_slug=job.slug,
                job_title=job.title,
                company_name=job.company_name,
                event_type=ev.event_type,
                created_at=ev.created_at,
            )
            for ev, job in ev_rows
        ],
        voice_sessions=[
            VoiceSessionSummaryOut(
                id=s.id,
                status=s.status,
                created_at=s.created_at,
                last_active_at=s.last_active_at,
            )
            for s in sessions
        ],
    )
