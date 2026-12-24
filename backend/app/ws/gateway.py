import asyncio
import json
from datetime import UTC, datetime
from uuid import UUID, uuid4

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.auth.security import ACCESS_COOKIE_NAME, decode_access_token
from app.core.redis import get_redis_client
from app.db.models import User, VoiceMessage, VoiceSession
from app.db.session import AsyncSessionLocal
from app.voice.sessions import (
    GUEST_SESSION_COOKIE,
    bump_generation_id,
    get_active_generation_id,
    verify_guest_session_cookie,
)

ws_router = APIRouter()


async def _authorize_ws(websocket: WebSocket, session_id: UUID) -> tuple[VoiceSession | None, UUID | None]:
    user_id: UUID | None = None
    access_token = websocket.cookies.get(ACCESS_COOKIE_NAME)
    if access_token:
        payload = decode_access_token(access_token)
        if payload and payload.get("sub"):
            try:
                user_id = UUID(str(payload["sub"]))
            except ValueError:
                user_id = None

    async with AsyncSessionLocal() as db:
        session = await db.scalar(select(VoiceSession).where(VoiceSession.id == session_id))
        if session is None or session.status != "active":
            return None, None

        if session.user_id is not None:
            if user_id is None or user_id != session.user_id:
                return None, None
            return session, user_id

        guest_sid = verify_guest_session_cookie(websocket.cookies.get(GUEST_SESSION_COOKIE))
        if guest_sid != session.id:
            return None, None
        return session, None


@ws_router.websocket("/ws/sessions/{session_id}")
async def voice_session_ws(websocket: WebSocket, session_id: UUID) -> None:
    session, user_id = await _authorize_ws(websocket, session_id)
    if session is None:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    active_gen = await get_active_generation_id(session.id, session.current_generation_id)
    await websocket.send_json(
        {
            "type": "session.state",
            "session_id": str(session.id),
            "turn_id": "",
            "task_id": "",
            "generation_id": active_gen,
            "ts": datetime.now(UTC).isoformat(),
            "payload": {
                "role": session.role_snapshot,
                "generation_id": active_gen,
                "ui_state_snapshot": dict(session.ui_state_snapshot or {}),
            },
        }
    )

    pubsub = None
    reader_task: asyncio.Task | None = None
    try:
        pubsub = get_redis_client().pubsub()
        await pubsub.subscribe(f"events:{session.id}")

        async def forward_events() -> None:
            assert pubsub is not None
            async for message in pubsub.listen():
                if message.get("type") != "message":
                    continue
                raw = message.get("data")
                if not raw:
                    continue
                data = json.loads(raw)
                # Drop stale events if generation_id fell behind.
                curr = await get_active_generation_id(session.id, active_gen)
                if data.get("type") != "task.cancelled" and data.get("generation_id", 0) < curr:
                    continue
                await websocket.send_json(data)

        reader_task = asyncio.create_task(forward_events())

        while True:
            incoming = await websocket.receive_json()
            msg_type = incoming.get("type")
            payload = incoming.get("payload") or {}

            if msg_type == "ui.ping":
                await websocket.send_json({"type": "ui.pong", "ts": datetime.now(UTC).isoformat()})
            elif msg_type in ("voice.turn_started", "task.cancel"):
                task_id_raw = payload.get("task_id")
                task_uuid = UUID(task_id_raw) if task_id_raw else None
                async with AsyncSessionLocal() as db:
                    db_sess = await db.scalar(
                        select(VoiceSession).where(VoiceSession.id == session_id)
                    )
                    if db_sess:
                        new_gen = await bump_generation_id(db, db_sess, task_id=task_uuid)
                        await websocket.send_json(
                            {
                                "type": "task.cancelled",
                                "session_id": str(session_id),
                                "turn_id": str(uuid4()),
                                "task_id": str(task_uuid) if task_uuid else "",
                                "generation_id": new_gen,
                                "ts": datetime.now(UTC).isoformat(),
                                "payload": {"superseded_by_generation_id": new_gen},
                            }
                        )
            elif msg_type == "voice.transcript_final":
                text = str(payload.get("text", "")).strip()
                role = "assistant" if payload.get("role") == "assistant" else "user"
                if text:
                    async with AsyncSessionLocal() as db:
                        gen_now = await get_active_generation_id(session_id, active_gen)
                        db.add(
                            VoiceMessage(
                                session_id=session_id,
                                turn_id=uuid4(),
                                speaker=role,
                                content=text[:4000],
                                generation_id=gen_now,
                            )
                        )
                        await db.commit()
            elif msg_type == "ui.route_changed":
                route = str(payload.get("route", "/"))[:200]
                async with AsyncSessionLocal() as db:
                    db_sess = await db.scalar(
                        select(VoiceSession).where(VoiceSession.id == session_id)
                    )
                    if db_sess:
                        snap = dict(db_sess.ui_state_snapshot or {})
                        snap["current_route"] = route
                        db_sess.ui_state_snapshot = snap
                        db_sess.last_active_at = datetime.now(UTC)
                        await db.commit()
    except WebSocketDisconnect:
        pass
    finally:
        if reader_task is not None:
            reader_task.cancel()
        if pubsub is not None:
            try:
                await pubsub.unsubscribe(f"events:{session.id}")
                await pubsub.aclose()
            except Exception:
                pass
        _ = user_id
