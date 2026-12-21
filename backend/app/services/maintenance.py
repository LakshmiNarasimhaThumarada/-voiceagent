from datetime import UTC, date, datetime

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Job


async def expire_past_due_jobs(session: AsyncSession, *, today: date | None = None) -> int:
    """Marks published jobs whose closing_date has passed as 'expired'."""
    ref = today or date.today()
    stmt = (
        update(Job)
        .where(
            Job.status == "published",
            Job.closing_date.is_not(None),
            Job.closing_date < ref,
        )
        .values(status="expired", updated_at=datetime.now(UTC))
    )
    result = await session.execute(stmt)
    await session.commit()
    return int(result.rowcount or 0)
