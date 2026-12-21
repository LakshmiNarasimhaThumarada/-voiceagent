from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AuditLog, Job, PendingConfirmation, User

CONFIRMATION_TTL_MINUTES = 10


async def record_audit_log(
    db: AsyncSession,
    *,
    actor: User,
    action: str,
    entity_type: str,
    entity_id: UUID | None,
    source: str = "rest",
    diff_json: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        actor_id=actor.id,
        actor_role=actor.role,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        source=source,
        diff_json=diff_json,
    )
    db.add(entry)
    return entry


async def create_pending_confirmation(
    db: AsyncSession,
    *,
    admin: User,
    action_type: str,
    target_entity_type: str,
    target_entity_id: UUID | None,
    before_snapshot: dict | None,
    after_payload: dict,
    summary_text: str,
    session_id: UUID | None = None,
) -> PendingConfirmation:
    row = PendingConfirmation(
        session_id=session_id,
        requested_by=admin.id,
        action_type=action_type,
        target_entity_type=target_entity_type,
        target_entity_id=target_entity_id,
        before_snapshot=before_snapshot,
        after_payload=after_payload,
        summary_text=summary_text,
        status="pending",
        expires_at=datetime.now(UTC) + timedelta(minutes=CONFIRMATION_TTL_MINUTES),
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def approve_confirmation(
    db: AsyncSession,
    *,
    confirmation_id: UUID,
    admin: User,
) -> PendingConfirmation:
    """Atomically executes a pending admin mutation bound to the requesting admin."""
    row = await db.scalar(
        select(PendingConfirmation)
        .where(PendingConfirmation.id == confirmation_id)
        .with_for_update()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending confirmation not found.",
        )
    if row.requested_by != admin.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requesting administrator can approve this confirmation.",
        )
    if row.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Confirmation is already {row.status}.",
        )
    now = datetime.now(UTC)
    if row.expires_at < now:
        row.status = "expired"
        row.resolved_at = now
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Confirmation expired. Please issue the command again.",
        )

    # Execute supported mutations atomically.
    if row.action_type == "update_deadline" and row.target_entity_id is not None:
        job = await db.scalar(select(Job).where(Job.id == row.target_entity_id))
        if job is None:
            row.status = "failed"
            row.resolved_at = now
            await db.commit()
            raise HTTPException(status_code=404, detail="Target job no longer exists.")
        new_date_str = row.after_payload.get("closing_date")
        job.closing_date = date.fromisoformat(new_date_str) if new_date_str else None
        job.updated_at = now
        await record_audit_log(
            db,
            actor=admin,
            action="job.deadline_updated",
            entity_type="job",
            entity_id=job.id,
            source="voice_confirmed",
            diff_json={"before": row.before_snapshot, "after": row.after_payload},
        )
    elif row.action_type == "publish_job" and row.target_entity_id is not None:
        job = await db.scalar(select(Job).where(Job.id == row.target_entity_id))
        if job is None:
            row.status = "failed"
            row.resolved_at = now
            await db.commit()
            raise HTTPException(status_code=404, detail="Target job no longer exists.")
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
            source="voice_confirmed",
            diff_json={"before": row.before_snapshot, "after": {"status": "published"}},
        )
    elif row.action_type == "delete_job" and row.target_entity_id is not None:
        job = await db.scalar(select(Job).where(Job.id == row.target_entity_id))
        if job is None:
            row.status = "failed"
            row.resolved_at = now
            await db.commit()
            raise HTTPException(status_code=404, detail="Target job no longer exists.")
        job.status = "expired"
        job.updated_at = now
        await record_audit_log(
            db,
            actor=admin,
            action="job.archived",
            entity_type="job",
            entity_id=job.id,
            source="voice_confirmed",
            diff_json={"before": row.before_snapshot, "after": {"status": "expired"}},
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported confirmation action: {row.action_type}",
        )

    row.status = "executed"
    row.resolved_at = now
    await db.commit()
    await db.refresh(row)
    return row


async def reject_confirmation(
    db: AsyncSession,
    *,
    confirmation_id: UUID,
    admin: User,
) -> PendingConfirmation:
    row = await db.scalar(
        select(PendingConfirmation).where(PendingConfirmation.id == confirmation_id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Pending confirmation not found.")
    if row.requested_by != admin.id:
        raise HTTPException(status_code=403, detail="Not permitted to reject this confirmation.")
    if row.status != "pending":
        raise HTTPException(status_code=409, detail=f"Confirmation is already {row.status}.")

    row.status = "rejected"
    row.resolved_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(row)
    return row
