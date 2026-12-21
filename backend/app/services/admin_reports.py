from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    AnalyticsDaily,
    ApplicationEvent,
    Article,
    ExamGuide,
    GeneratedReport,
    Job,
    User,
)
from app.schemas.admin import AnalyticsSummaryOut


async def get_analytics_summary(db: AsyncSession) -> AnalyticsSummaryOut:
    today = date.today()
    tomorrow = today + timedelta(days=1)
    week_ago = datetime.now(UTC) - timedelta(days=7)

    async def _count_jobs(status_val: str) -> int:
        return int(
            (await db.scalar(select(func.count(Job.id)).where(Job.status == status_val))) or 0
        )

    expiring_tomorrow = int(
        (
            await db.scalar(
                select(func.count(Job.id)).where(
                    Job.status == "published",
                    Job.closing_date.is_not(None),
                    Job.closing_date >= today,
                    Job.closing_date <= tomorrow,
                )
            )
        )
        or 0
    )

    views_7d = int(
        (
            await db.scalar(
                select(func.count(ApplicationEvent.id)).where(
                    ApplicationEvent.event_type == "viewed",
                    ApplicationEvent.created_at >= week_ago,
                )
            )
        )
        or 0
    )
    apply_7d = int(
        (
            await db.scalar(
                select(func.count(ApplicationEvent.id)).where(
                    ApplicationEvent.event_type == "apply_clicked",
                    ApplicationEvent.created_at >= week_ago,
                )
            )
        )
        or 0
    )

    return AnalyticsSummaryOut(
        published_jobs=await _count_jobs("published"),
        pending_jobs=await _count_jobs("pending"),
        draft_jobs=await _count_jobs("draft"),
        expired_jobs=await _count_jobs("expired"),
        expiring_tomorrow=expiring_tomorrow,
        published_articles=int(
            (await db.scalar(select(func.count(Article.id)).where(Article.status == "published")))
            or 0
        ),
        published_exams=int(
            (
                await db.scalar(
                    select(func.count(ExamGuide.id)).where(ExamGuide.status == "published")
                )
            )
            or 0
        ),
        views_last_7_days=views_7d,
        apply_clicks_last_7_days=apply_7d,
        total_users=int((await db.scalar(select(func.count(User.id)))) or 0),
    )


async def generate_weekly_report(
    db: AsyncSession,
    *,
    requested_by: UUID,
    session_id: UUID | None = None,
) -> GeneratedReport:
    period_end = date.today()
    period_start = period_end - timedelta(days=7)
    summary = await get_analytics_summary(db)

    report = GeneratedReport(
        requested_by=requested_by,
        session_id=session_id,
        report_type="weekly_jobs",
        period_start=period_start,
        period_end=period_end,
        payload=summary.model_dump(mode="json"),
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return report


async def rollup_analytics_daily(db: AsyncSession, *, target_day: date | None = None) -> int:
    day = target_day or date.today()
    start = datetime(day.year, day.month, day.day, tzinfo=UTC)
    end = start + timedelta(days=1)

    stmt = (
        select(ApplicationEvent.event_type, func.count(ApplicationEvent.id))
        .where(ApplicationEvent.created_at >= start, ApplicationEvent.created_at < end)
        .group_by(ApplicationEvent.event_type)
    )
    rows = (await db.execute(stmt)).all()
    count = 0
    for event_type, total in rows:
        upsert = pg_insert(AnalyticsDaily).values(
            day=day,
            metric_key=event_type,
            dimension="all",
            value=int(total),
            updated_at=datetime.now(UTC),
        )
        upsert = upsert.on_conflict_do_update(
            index_elements=["day", "metric_key", "dimension"],
            set_={"value": int(total), "updated_at": datetime.now(UTC)},
        )
        await db.execute(upsert)
        count += 1
    await db.commit()
    return count
