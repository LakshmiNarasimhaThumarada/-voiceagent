"""Lightweight Redis Streams background worker for maintenance, rollups, and reports.

Run:
    python -m worker.main
"""

import asyncio
import json
import os
import socket
from datetime import UTC, datetime
from uuid import UUID

from app.core.redis import close_redis_client, get_redis_client
from app.db.session import AsyncSessionLocal
from app.services.admin_reports import generate_weekly_report, rollup_analytics_daily
from app.services.maintenance import expire_past_due_jobs

STREAM_NAME = "stream:bg_tasks"
GROUP_NAME = "bg-workers"
WORKER_ID = os.getenv("WORKER_ID", f"{socket.gethostname()}-{os.getpid()}")


async def handle_task(task: dict[str, str]) -> None:
    operation = task.get("operation", "")
    payload = json.loads(task.get("payload_json", "{}"))

    async with AsyncSessionLocal() as db:
        if operation == "expire_jobs":
            count = await expire_past_due_jobs(db)
            print(f"[{WORKER_ID}] Expired {count} past-due jobs")
        elif operation == "analytics_rollup":
            count = await rollup_analytics_daily(db)
            print(f"[{WORKER_ID}] Rolled up {count} daily metric rows")
        elif operation == "weekly_report":
            requested_by = UUID(payload["requested_by"])
            session_id = UUID(payload["session_id"]) if payload.get("session_id") else None
            report = await generate_weekly_report(
                db, requested_by=requested_by, session_id=session_id
            )
            print(f"[{WORKER_ID}] Generated weekly report {report.id}")


async def run_worker() -> None:
    redis = get_redis_client()
    try:
        await redis.xgroup_create(STREAM_NAME, GROUP_NAME, id="0", mkstream=True)
    except Exception:
        pass

    print(f"[{WORKER_ID}] Listening on {STREAM_NAME} ({GROUP_NAME})...")
    try:
        while True:
            await redis.setex(f"hb:worker:{WORKER_ID}", 30, datetime.now(UTC).isoformat())
            messages = await redis.xreadgroup(
                GROUP_NAME, WORKER_ID, {STREAM_NAME: ">"}, count=10, block=3000
            )
            for _stream, entries in messages:
                for msg_id, fields in entries:
                    try:
                        await handle_task(fields)
                        await redis.xack(STREAM_NAME, GROUP_NAME, msg_id)
                    except Exception as exc:
                        print(f"[{WORKER_ID}] Task {msg_id} failed: {exc}")
    finally:
        await close_redis_client()


if __name__ == "__main__":
    asyncio.run(run_worker())
