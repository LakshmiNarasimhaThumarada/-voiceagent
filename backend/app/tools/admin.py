from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.confirmations.service import approve_confirmation, create_pending_confirmation
from app.db.models import Job, User, VoiceSession
from app.services.admin_reports import generate_weekly_report, get_analytics_summary

ADMIN_TOOL_NAMES = {
    "admin_list_pending_jobs",
    "admin_list_expiring_jobs",
    "admin_get_traffic_stats",
    "admin_generate_weekly_report",
    "admin_propose_update_deadline",
    "admin_propose_publish_job",
    "admin_propose_delete_job",
    "confirm_pending_action",
}


def get_admin_realtime_tool_definitions() -> list[dict[str, Any]]:
    """Admin-only OpenAI Realtime GA tool schemas. Injected ONLY when role == 'admin'."""
    return [
        {
            "type": "function",
            "name": "admin_list_pending_jobs",
            "description": "List all job posts waiting for editorial review (admin only).",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "admin_list_expiring_jobs",
            "description": "List published jobs expiring within N days (default 1 = tomorrow).",
            "parameters": {
                "type": "object",
                "properties": {"days": {"type": "integer", "minimum": 0, "maximum": 90}},
            },
        },
        {
            "type": "function",
            "name": "admin_get_traffic_stats",
            "description": "Return portal traffic, views, apply clicks, and job status counts.",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "admin_generate_weekly_report",
            "description": "Generate and store a weekly jobs and activity report.",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "admin_propose_update_deadline",
            "description": (
                "Propose updating a job's application deadline. Does NOT save immediately — "
                "creates a pending confirmation card for explicit admin approval."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "job_ref": {"type": "string"},
                    "closing_date": {"type": "string", "description": "ISO YYYY-MM-DD"},
                },
                "required": ["job_ref", "closing_date"],
            },
        },
        {
            "type": "function",
            "name": "admin_propose_publish_job",
            "description": "Propose publishing a draft/pending job (requires 2-step confirmation).",
            "parameters": {
                "type": "object",
                "properties": {"job_ref": {"type": "string"}},
                "required": ["job_ref"],
            },
        },
        {
            "type": "function",
            "name": "admin_propose_delete_job",
            "description": "Propose archiving/deleting a job (requires 2-step confirmation).",
            "parameters": {
                "type": "object",
                "properties": {"job_ref": {"type": "string"}},
                "required": ["job_ref"],
            },
        },
        {
            "type": "function",
            "name": "confirm_pending_action",
            "description": "Approve and execute an already-open pending confirmation after explicit admin confirmation.",
            "parameters": {
                "type": "object",
                "properties": {
                    "confirmation_id": {"type": "string"},
                    "confirmed": {"type": "boolean"},
                },
                "required": ["confirmation_id", "confirmed"],
            },
        },
    ]


def _make_cmd(
    cmd_type: str,
    *,
    session_id: UUID,
    turn_id: UUID,
    task_id: UUID,
    generation_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return {
        "type": cmd_type,
        "session_id": str(session_id),
        "turn_id": str(turn_id),
        "task_id": str(task_id),
        "generation_id": generation_id,
        "ts": datetime.now(UTC).isoformat(),
        "payload": payload,
    }


async def _find_any_job(db: AsyncSession, job_ref: str) -> Job | None:
    cleaned = job_ref.strip()
    try:
        parsed_id = UUID(cleaned)
        return await db.scalar(select(Job).where(Job.id == parsed_id))
    except ValueError:
        return await db.scalar(select(Job).where(Job.slug == cleaned))


async def execute_admin_tool(
    db: AsyncSession,
    *,
    session: VoiceSession,
    admin: User,
    tool_name: str,
    arguments: dict[str, Any],
    turn_id: UUID,
    task_id: UUID,
    generation_id: int,
) -> dict[str, Any]:
    def cmd(cmd_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        return _make_cmd(
            cmd_type,
            session_id=session.id,
            turn_id=turn_id,
            task_id=task_id,
            generation_id=generation_id,
            payload=payload,
        )

    if tool_name == "admin_list_pending_jobs":
        rows = (
            await db.scalars(
                select(Job).where(Job.status == "pending").order_by(Job.created_at.desc()).limit(25)
            )
        ).all()
        items = [
            {"id": str(j.id), "slug": j.slug, "title": j.title, "company_name": j.company_name}
            for j in rows
        ]
        msg = f"There {'is' if len(items) == 1 else 'are'} {len(items)} pending job post{'' if len(items) == 1 else 's'}."
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"items": items, "count": len(items)},
            "ui_commands": [cmd("ui.navigate", {"route": "/admin?tab=jobs"})],
        }

    if tool_name == "admin_list_expiring_jobs":
        days = int(arguments.get("days", 1))
        days = max(0, min(days, 90))
        today = date.today()
        rows = (
            await db.scalars(
                select(Job)
                .where(
                    Job.status == "published",
                    Job.closing_date.is_not(None),
                    Job.closing_date >= today,
                    Job.closing_date <= today + timedelta(days=days),
                )
                .order_by(Job.closing_date.asc())
            )
        ).all()
        items = [
            {
                "id": str(j.id),
                "slug": j.slug,
                "title": j.title,
                "closing_date": j.closing_date.isoformat() if j.closing_date else None,
            }
            for j in rows
        ]
        msg = f"Found {len(items)} published job{'' if len(items) == 1 else 's'} expiring within {days} day{'' if days == 1 else 's'}."
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"items": items, "count": len(items)},
            "ui_commands": [cmd("ui.navigate", {"route": "/admin?tab=jobs"})],
        }

    if tool_name == "admin_get_traffic_stats":
        summary = await get_analytics_summary(db)
        msg = (
            f"{summary.published_jobs} published jobs, {summary.pending_jobs} pending, "
            f"{summary.expiring_tomorrow} expiring tomorrow, "
            f"{summary.views_last_7_days} views and {summary.apply_clicks_last_7_days} apply clicks "
            f"in the last 7 days."
        )
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": summary.model_dump(mode="json"),
            "ui_commands": [cmd("ui.navigate", {"route": "/admin?tab=overview"})],
        }

    if tool_name == "admin_generate_weekly_report":
        report = await generate_weekly_report(db, requested_by=admin.id, session_id=session.id)
        msg = (
            f"Generated weekly report covering {report.period_start.isoformat()} to "
            f"{report.period_end.isoformat()}."
        )
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {
                "report_id": str(report.id),
                "period_start": report.period_start.isoformat(),
                "period_end": report.period_end.isoformat(),
                "payload": report.payload,
            },
            "ui_commands": [cmd("ui.toast", {"level": "success", "message": "Weekly report generated."})],
        }

    if tool_name == "admin_propose_update_deadline":
        job = await _find_any_job(db, str(arguments.get("job_ref", "")))
        if job is None:
            return {
                "status": "error",
                "spoken_hint": "I couldn't find that job listing.",
                "result_summary": "Target job not found.",
                "data": {},
                "ui_commands": [],
            }
        raw_date = str(arguments.get("closing_date", "")).strip()
        try:
            new_date = date.fromisoformat(raw_date)
        except ValueError:
            return {
                "status": "error",
                "spoken_hint": "Please provide a valid date in YYYY-MM-DD format.",
                "result_summary": "Invalid ISO closing_date.",
                "data": {},
                "ui_commands": [],
            }
        before = {"closing_date": job.closing_date.isoformat() if job.closing_date else None}
        after = {"closing_date": new_date.isoformat()}
        summary = f"Update closing deadline for '{job.title}' to {new_date.isoformat()}."
        conf = await create_pending_confirmation(
            db,
            admin=admin,
            action_type="update_deadline",
            target_entity_type="job",
            target_entity_id=job.id,
            before_snapshot=before,
            after_payload=after,
            summary_text=summary,
            session_id=session.id,
        )
        msg = f"Ready to update deadline for {job.title} to {new_date.isoformat()}. Please confirm before I save."
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"confirmation_id": str(conf.id), "status": conf.status},
            "ui_commands": [
                cmd(
                    "ui.request_confirmation",
                    {
                        "confirmation_id": str(conf.id),
                        "action_type": conf.action_type,
                        "summary_text": conf.summary_text,
                        "before_snapshot": before,
                        "after_payload": after,
                        "expires_at": conf.expires_at.isoformat(),
                    },
                )
            ],
        }

    if tool_name in ("admin_propose_publish_job", "admin_propose_delete_job"):
        job = await _find_any_job(db, str(arguments.get("job_ref", "")))
        if job is None:
            return {
                "status": "error",
                "spoken_hint": "I couldn't find that job listing.",
                "result_summary": "Target job not found.",
                "data": {},
                "ui_commands": [],
            }
        is_publish = tool_name == "admin_propose_publish_job"
        action_type = "publish_job" if is_publish else "delete_job"
        new_status = "published" if is_publish else "expired"
        before = {"status": job.status}
        after = {"status": new_status}
        summary = (
            f"Publish '{job.title}' publicly."
            if is_publish
            else f"Archive/remove '{job.title}' from public listings."
        )
        conf = await create_pending_confirmation(
            db,
            admin=admin,
            action_type=action_type,
            target_entity_type="job",
            target_entity_id=job.id,
            before_snapshot=before,
            after_payload=after,
            summary_text=summary,
            session_id=session.id,
        )
        msg = f"{summary} Please confirm explicitly before I execute this change."
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"confirmation_id": str(conf.id), "status": conf.status},
            "ui_commands": [
                cmd(
                    "ui.request_confirmation",
                    {
                        "confirmation_id": str(conf.id),
                        "action_type": conf.action_type,
                        "summary_text": conf.summary_text,
                        "before_snapshot": before,
                        "after_payload": after,
                        "expires_at": conf.expires_at.isoformat(),
                    },
                )
            ],
        }

    if tool_name == "confirm_pending_action":
        if not arguments.get("confirmed"):
            return {
                "status": "completed",
                "spoken_hint": "Confirmation not received. No changes were made.",
                "result_summary": "Explicit confirmation required.",
                "data": {},
                "ui_commands": [],
            }
        try:
            conf_uuid = UUID(str(arguments.get("confirmation_id", "")))
        except ValueError:
            return {
                "status": "error",
                "spoken_hint": "Invalid confirmation ID.",
                "result_summary": "Malformed confirmation_id.",
                "data": {},
                "ui_commands": [],
            }
        row = await approve_confirmation(db, confirmation_id=conf_uuid, admin=admin)
        msg = f"Confirmed and executed: {row.summary_text}"
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"confirmation_id": str(row.id), "status": row.status},
            "ui_commands": [cmd("ui.toast", {"level": "success", "message": msg})],
        }

    return {
        "status": "forbidden",
        "spoken_hint": "That admin action is not available.",
        "result_summary": f"Unknown admin tool '{tool_name}'.",
        "data": {},
        "ui_commands": [],
    }
