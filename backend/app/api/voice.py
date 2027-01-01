from datetime import UTC, datetime
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.visitor_graph import build_visitor_tool_graph
from app.auth.deps import get_current_user_optional, require_seeker_or_admin
from app.core.config import get_settings
from app.core.redis import get_redis_client
from app.db.models import User, VoiceMessage, VoiceSession
from app.db.session import get_db
from app.schemas.voice import (
    CancelTaskIn,
    CancelTaskOut,
    RealtimeTokenOut,
    ToolExecuteIn,
    ToolExecuteOut,
    UICommandEnvelope,
    UtteranceIn,
    UtteranceOut,
    VoiceIntroOut,
    VoiceSessionCreateOut,
    VoiceSessionStateOut,
)
from pydantic import BaseModel, Field

import io
import json
import time
from fastapi import Query
from fastapi.responses import StreamingResponse
from app.voice.free_agent import (
    route_utterance,
    transcribe_audio_with_gemini,
    transcribe_audio_with_groq,
)
from app.voice.sessions import (
    OPENAI_WEBRTC_URL,
    SESSION_TTL_SECONDS,
    WELCOME_TRANSCRIPT,
    bump_generation_id,
    get_active_generation_id,
    load_owned_session,
    mint_realtime_client_secret,
    publish_session_event,
    set_guest_session_cookie,
)

router = APIRouter(prefix="/voice", tags=["voice"])


@router.get("/intro", response_model=VoiceIntroOut, summary="Cached <=60s welcome intro")
async def get_voice_intro(
    user: User | None = Depends(get_current_user_optional),
) -> VoiceIntroOut:
    settings = get_settings()
    if user is None:
        return VoiceIntroOut(
            site_name=settings.app_name,
            transcript="Please sign in or create a free account to talk with VoicePilot.",
            duration_seconds=5,
            audio_url=None,
            max_duration_seconds=60,
        )
    first_name = user.full_name.strip().split(" ")[0]
    return VoiceIntroOut(
        site_name=settings.app_name,
        transcript=(
            f"Hi {first_name}! Welcome back to VoicePilot AI Jobs Portal. "
            "Ask me to search verified jobs, filter by salary or location, compare roles, "
            "or explain eligibility."
        ),
        duration_seconds=12,
        audio_url=None,
        max_duration_seconds=60,
    )


@router.post(
    "/sessions",
    response_model=VoiceSessionCreateOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create isolated voice session (login required)",
)
async def create_voice_session(
    response: Response,
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> VoiceSessionCreateOut:
    role = user.role
    first_name = user.full_name.strip().split(" ")[0]
    welcome = (
        f"Hi {first_name}! Welcome to VoicePilot. "
        "What jobs can I help you find today?"
    )
    session = VoiceSession(
        user_id=user.id,
        role_snapshot=role,
        current_generation_id=0,
        ui_state_snapshot={"user_name": user.full_name},
        status="active",
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)

    try:
        await get_redis_client().setex(f"gen:{session.id}", SESSION_TTL_SECONDS, "0")
    except Exception:
        pass

    _ = response
    return VoiceSessionCreateOut(
        session_id=session.id,
        role=session.role_snapshot,
        user_name=user.full_name,
        welcome_message=welcome,
        current_generation_id=session.current_generation_id,
        status=session.status,
        created_at=session.created_at,
    )


@router.get(
    "/sessions/{session_id}",
    response_model=VoiceSessionStateOut,
    summary="Recover voice session state",
)
async def get_voice_session(
    session_id: UUID,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> VoiceSessionStateOut:
    session = await load_owned_session(db, session_id=session_id, user=user, request=request)
    active_gen = await get_active_generation_id(session.id, session.current_generation_id)
    msgs = (
        await db.scalars(
            select(VoiceMessage)
            .where(VoiceMessage.session_id == session.id)
            .order_by(VoiceMessage.created_at.desc())
            .limit(20)
        )
    ).all()
    msgs.reverse()

    return VoiceSessionStateOut(
        session_id=session.id,
        role=session.role_snapshot,
        current_generation_id=active_gen,
        status=session.status,
        ui_state_snapshot=dict(session.ui_state_snapshot or {}),
        recent_messages=[
            {
                "id": str(m.id),
                "turn_id": str(m.turn_id),
                "speaker": m.speaker,
                "content": m.content,
                "generation_id": m.generation_id,
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ],
    )


@router.post(
    "/sessions/{session_id}/realtime-token",
    response_model=RealtimeTokenOut,
    summary="Mint short-lived OpenAI Realtime GA ephemeral secret (ek_...)",
)
async def create_realtime_token(
    session_id: UUID,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> RealtimeTokenOut:
    session = await load_owned_session(db, session_id=session_id, user=user, request=request)
    settings = get_settings()

    try:
        rl_key = f"rl:rt_token:{session.id}"
        count = await get_redis_client().incr(rl_key)
        if count == 1:
            await get_redis_client().expire(rl_key, 60)
        if count > 10:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many realtime token requests. Please wait a minute.",
            )
    except HTTPException:
        raise
    except Exception:
        pass

    secret, expires_at = await mint_realtime_client_secret(
        session.role_snapshot,
        user_name=user.full_name if user is not None else None,
    )
    active_gen = await get_active_generation_id(session.id, session.current_generation_id)
    return RealtimeTokenOut(
        client_secret=secret,
        expires_at=expires_at,
        webrtc_url=OPENAI_WEBRTC_URL,
        model=settings.openai_realtime_model,
        voice=settings.openai_realtime_voice,
        generation_id=active_gen,
    )


@router.post(
    "/sessions/{session_id}/tools/{tool_name}",
    response_model=ToolExecuteOut,
    summary="Execute a role-scoped voice tool through LangGraph",
)
async def execute_tool(
    session_id: UUID,
    tool_name: str,
    payload: ToolExecuteIn,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> ToolExecuteOut:
    session = await load_owned_session(db, session_id=session_id, user=user, request=request)
    active_gen = await get_active_generation_id(session.id, session.current_generation_id)
    gen_id = active_gen if payload.generation_id is None else payload.generation_id
    turn_id = payload.turn_id or uuid4()
    task_id = payload.task_id or uuid4()

    graph = build_visitor_tool_graph(db=db, session=session, user=user)
    final_state = await graph.ainvoke(
        {
            "tool_name": tool_name,
            "arguments": payload.arguments,
            "turn_id": str(turn_id),
            "task_id": str(task_id),
            "generation_id": gen_id,
            "active_generation_id": active_gen,
            "role": session.role_snapshot,
            "status": "pending",
            "spoken_hint": "",
            "result_summary": "",
            "data": {},
            "ui_commands": [],
        }
    )

    if final_state["status"] == "completed":
        db.add(
            VoiceMessage(
                session_id=session.id,
                turn_id=turn_id,
                speaker="tool",
                content=final_state["result_summary"],
                tool_meta={"tool_name": tool_name, "arguments": payload.arguments},
                generation_id=gen_id,
            )
        )
        session.last_active_at = datetime.now(UTC)
        await db.commit()

        for ui_cmd in final_state["ui_commands"]:
            await publish_session_event(session.id, ui_cmd)

    return ToolExecuteOut(
        status=final_state["status"],
        tool_name=tool_name,
        generation_id=gen_id,
        active_generation_id=final_state["active_generation_id"],
        spoken_hint=final_state["spoken_hint"],
        result_summary=final_state["result_summary"],
        data=final_state["data"],
        ui_commands=[UICommandEnvelope(**cmd) for cmd in final_state["ui_commands"]],
    )


@router.post(
    "/sessions/{session_id}/utterance",
    response_model=UtteranceOut,
    summary="Route free-tier voice transcript via Groq -> Gemini -> fallback into LangGraph",
)
async def handle_utterance(
    session_id: UUID,
    payload: UtteranceIn,
    request: Request,
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> UtteranceOut:
    session = await load_owned_session(db, session_id=session_id, user=user, request=request)
    active_gen = await get_active_generation_id(session.id, session.current_generation_id)
    gen_id = active_gen if payload.generation_id is None else payload.generation_id
    turn_id = uuid4()
    task_id = uuid4()

    t_start = time.perf_counter()
    text = payload.text.strip()
    tool_name, args, reply_hint, provider = await route_utterance(
        text, session.role_snapshot, user_name=user.full_name
    )
    route_ms = round((time.perf_counter() - t_start) * 1000, 1)

    db.add(
        VoiceMessage(
            session_id=session.id,
            turn_id=turn_id,
            speaker="user",
            content=text,
            generation_id=gen_id,
        )
    )

    # Handle pure conversational replies (greetings, general questions) directly without forcing a page jump!
    if tool_name == "chat":
        spoken = reply_hint or (
            "I am VoicePilot! Ask me to search verified jobs, filter by salary or location, "
            "compare roles, or open career articles."
        )
        db.add(
            VoiceMessage(
                session_id=session.id,
                turn_id=turn_id,
                speaker="assistant",
                content=spoken,
                tool_meta={"tool_name": "chat", "provider": provider},
                generation_id=gen_id,
            )
        )
        session.last_active_at = datetime.now(UTC)
        await db.commit()
        print(
            json.dumps(
                {
                    "event": "voice_timing",
                    "provider": provider,
                    "tool": "chat",
                    "route_ms": route_ms,
                    "total_ms": round((time.perf_counter() - t_start) * 1000, 1),
                }
            ),
            flush=True,
        )
        return UtteranceOut(
            status="completed",
            tool_name="chat",
            generation_id=gen_id,
            active_generation_id=active_gen,
            spoken_hint=spoken,
            result_summary=spoken,
            data={},
            ui_commands=[],
            transcript=text,
            provider=provider,
        )

    t_graph = time.perf_counter()
    graph = build_visitor_tool_graph(db=db, session=session, user=user)
    final_state = await graph.ainvoke(
        {
            "tool_name": tool_name,
            "arguments": args,
            "turn_id": str(turn_id),
            "task_id": str(task_id),
            "generation_id": gen_id,
            "active_generation_id": active_gen,
            "role": session.role_snapshot,
            "status": "pending",
            "spoken_hint": "",
            "result_summary": "",
            "data": {},
            "ui_commands": [],
        }
    )
    graph_ms = round((time.perf_counter() - t_graph) * 1000, 1)

    if final_state["status"] == "completed":
        db.add(
            VoiceMessage(
                session_id=session.id,
                turn_id=turn_id,
                speaker="assistant",
                content=final_state["spoken_hint"] or final_state["result_summary"],
                tool_meta={"tool_name": tool_name, "arguments": args, "provider": provider},
                generation_id=gen_id,
            )
        )
        session.last_active_at = datetime.now(UTC)
    await db.commit()

    if final_state["status"] == "completed":
        for ui_cmd in final_state["ui_commands"]:
            await publish_session_event(session.id, ui_cmd)

    print(
        json.dumps(
            {
                "event": "voice_timing",
                "provider": provider,
                "tool": tool_name,
                "route_ms": route_ms,
                "graph_ms": graph_ms,
                "total_ms": round((time.perf_counter() - t_start) * 1000, 1),
            }
        ),
        flush=True,
    )

    return UtteranceOut(
        status=final_state["status"],
        tool_name=tool_name,
        generation_id=gen_id,
        active_generation_id=final_state["active_generation_id"],
        spoken_hint=final_state["spoken_hint"],
        result_summary=final_state["result_summary"],
        data=final_state["data"],
        ui_commands=[UICommandEnvelope(**cmd) for cmd in final_state["ui_commands"]],
        transcript=text,
        provider=provider,
    )


@router.post(
    "/sessions/{session_id}/audio-utterance",
    response_model=UtteranceOut,
    summary="Transcribe recorded browser audio with Groq Whisper and run LangGraph",
)
async def handle_audio_utterance(
    session_id: UUID,
    request: Request,
    file: UploadFile = File(...),
    generation_id: int | None = Form(default=None),
    user: User = Depends(require_seeker_or_admin),
    db: AsyncSession = Depends(get_db),
) -> UtteranceOut:
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording.")
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio clip too large (max 10 MB).")

    filename = file.filename or "speech.wav"
    content_type = file.content_type or "audio/wav"
    errors: list[str] = []
    transcript = ""

    # 1. Try Groq Whisper first (fastest), then automatically fall back to Gemini native audio.
    t_stt = time.perf_counter()
    try:
        transcript = await transcribe_audio_with_groq(
            audio_bytes, filename=filename, content_type=content_type
        )
    except RuntimeError as exc:
        errors.append(str(exc))
        if "too short" in str(exc).lower():
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        try:
            transcript = await transcribe_audio_with_gemini(audio_bytes, mime_type=content_type)
        except RuntimeError as gem_exc:
            errors.append(str(gem_exc))
            raise HTTPException(
                status_code=503,
                detail=" | ".join(errors),
            ) from gem_exc
    print(
        json.dumps(
            {
                "event": "voice_stt_timing",
                "bytes": len(audio_bytes),
                "stt_ms": round((time.perf_counter() - t_stt) * 1000, 1),
            }
        ),
        flush=True,
    )

    if not transcript:
        raise HTTPException(
            status_code=422,
            detail="Could not hear clear speech. Please try speaking closer to the mic.",
        )

    return await handle_utterance(
        session_id=session_id,
        payload=UtteranceIn(text=transcript, generation_id=generation_id),
        request=request,
        user=user,
        db=db,
    )


_TTS_CACHE: dict[tuple[str, str], bytes] = {}


class TtsRequestIn(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    voice: str = Field(default="en-IN-NeerjaNeural", max_length=80)


def _build_tts_stream_response(cleaned_text: str, voice: str) -> StreamingResponse:
    import edge_tts

    headers = {
        "Cache-Control": "private, max-age=3600",
        "X-Accel-Buffering": "no",
    }
    cache_key = (voice, cleaned_text)
    if cache_key in _TTS_CACHE:
        return StreamingResponse(
            io.BytesIO(_TTS_CACHE[cache_key]),
            media_type="audio/mpeg",
            headers=headers,
        )

    async def audio_stream():
        audio_buffer = io.BytesIO()
        communicate = edge_tts.Communicate(cleaned_text, voice, rate="+14%")
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                data = chunk["data"]
                audio_buffer.write(data)
                yield data
        raw = audio_buffer.getvalue()
        if raw and len(_TTS_CACHE) < 400 and len(raw) < 512_000:
            _TTS_CACHE[cache_key] = raw

    return StreamingResponse(audio_stream(), media_type="audio/mpeg", headers=headers)


@router.get("/tts", summary="Progressive streaming MP3 speech (starts playing on first frame!)")
async def synthesize_speech_stream_get(
    text: str = Query(..., min_length=1, max_length=600),
    voice: str = Query(default="en-IN-NeerjaNeural", max_length=80),
    _user: User = Depends(require_seeker_or_admin),
) -> StreamingResponse:
    return _build_tts_stream_response(text.strip(), voice)


@router.post("/tts", summary="Stream natural neural AI speech (MP3) using edge-tts")
async def synthesize_speech(
    payload: TtsRequestIn,
    _user: User = Depends(require_seeker_or_admin),
) -> StreamingResponse:
    return _build_tts_stream_response(payload.text.strip(), payload.voice)


@router.post(
    "/sessions/{session_id}/cancel",
    response_model=CancelTaskOut,
    summary="Cancel active turn/task and bump generation_id fence",
)
async def cancel_session_task(
    session_id: UUID,
    payload: CancelTaskIn,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> CancelTaskOut:
    session = await load_owned_session(db, session_id=session_id, user=user, request=request)
    new_gen = await bump_generation_id(db, session, task_id=payload.task_id)

    event = {
        "type": "task.cancelled",
        "session_id": str(session.id),
        "turn_id": str(uuid4()),
        "task_id": str(payload.task_id) if payload.task_id else "",
        "generation_id": new_gen,
        "ts": datetime.now(UTC).isoformat(),
        "payload": {
            "task_id": str(payload.task_id) if payload.task_id else None,
            "reason": payload.reason,
            "superseded_by_generation_id": new_gen,
        },
    }
    await publish_session_event(session.id, event)
    return CancelTaskOut(
        session_id=session.id,
        cancelled_task_id=str(payload.task_id) if payload.task_id else None,
        new_generation_id=new_gen,
    )


@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Close voice session and clear Redis fencing keys",
)
async def close_voice_session(
    session_id: UUID,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> None:
    session = await load_owned_session(db, session_id=session_id, user=user, request=request)
    session.status = "closed"
    session.last_active_at = datetime.now(UTC)
    await db.commit()
    try:
        await get_redis_client().delete(f"gen:{session.id}")
    except Exception:
        pass
