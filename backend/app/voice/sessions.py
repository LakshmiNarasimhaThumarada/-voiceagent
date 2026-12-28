import json
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import httpx
import jwt
from fastapi import HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.redis import get_redis_client
from app.db.models import User, VoiceSession
from app.tools.visitor import get_realtime_tool_definitions

GUEST_SESSION_COOKIE = "vp_guest_sid"
OPENAI_CLIENT_SECRETS_URL = "https://api.openai.com/v1/realtime/client_secrets"
OPENAI_WEBRTC_URL = "https://api.openai.com/v1/realtime/calls"
SESSION_TTL_SECONDS = 7200  # 2 hours

WELCOME_TRANSCRIPT = (
    "Welcome to VoicePilot AI Jobs Portal! You can search verified government and private jobs "
    "just by speaking. Try saying: find Java developer jobs for freshers, show remote jobs in "
    "Hyderabad, filter salaries above 5 LPA, or ask me to compare jobs and explain eligibility. "
    "Interrupt me anytime to change your search."
)


def sign_guest_session_cookie(session_id: UUID) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {
        "sid": str(session_id),
        "type": "guest_voice",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=SESSION_TTL_SECONDS)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def verify_guest_session_cookie(token: str | None) -> UUID | None:
    if not token:
        return None
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        if payload.get("type") != "guest_voice":
            return None
        return UUID(str(payload["sid"]))
    except (jwt.PyJWTError, ValueError, KeyError):
        return None


def set_guest_session_cookie(response: Response, session_id: UUID) -> None:
    settings = get_settings()
    response.set_cookie(
        key=GUEST_SESSION_COOKIE,
        value=sign_guest_session_cookie(session_id),
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        max_age=SESSION_TTL_SECONDS,
        path="/",
    )


async def get_active_generation_id(session_id: UUID, db_fallback: int = 0) -> int:
    try:
        redis = get_redis_client()
        val = await redis.get(f"gen:{session_id}")
        if val is not None:
            return int(val)
        await redis.setex(f"gen:{session_id}", SESSION_TTL_SECONDS, str(db_fallback))
    except Exception:
        pass
    return db_fallback


async def bump_generation_id(
    db: AsyncSession, session: VoiceSession, *, task_id: UUID | None = None
) -> int:
    new_gen = session.current_generation_id + 1
    try:
        redis = get_redis_client()
        new_gen = int(await redis.incr(f"gen:{session.id}"))
        await redis.expire(f"gen:{session.id}", SESSION_TTL_SECONDS)
        if task_id is not None:
            await redis.setex(f"cancel:{session.id}:{task_id}", 600, "1")
    except Exception:
        pass

    session.current_generation_id = new_gen
    session.last_active_at = datetime.now(UTC)
    await db.commit()
    return new_gen


async def publish_session_event(session_id: UUID, event: dict[str, Any]) -> None:
    try:
        redis = get_redis_client()
        await redis.publish(f"events:{session_id}", json.dumps(event))
    except Exception:
        pass


async def load_owned_session(
    db: AsyncSession,
    *,
    session_id: UUID,
    user: User | None,
    request: Request | None = None,
    guest_cookie_token: str | None = None,
) -> VoiceSession:
    session = await db.scalar(select(VoiceSession).where(VoiceSession.id == session_id))
    if session is None or session.status != "active":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Voice session not found or closed.",
        )

    if session.user_id is not None:
        if user is None or user.id != session.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this voice session.",
            )
        return session

    # Guest session: verify signed anonymous session cookie matches session_id.
    raw_token = guest_cookie_token
    if raw_token is None and request is not None:
        raw_token = request.cookies.get(GUEST_SESSION_COOKIE)
    cookie_sid = verify_guest_session_cookie(raw_token)
    if cookie_sid != session.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing voice session cookie.",
        )
    return session


def build_realtime_session_config(role: str, user_name: str | None = None) -> dict[str, Any]:
    settings = get_settings()
    first_name = (user_name or "").strip().split(" ")[0] if user_name else ""
    name_clause = (
        f" The logged-in user's name is {first_name}. Greet them warmly by name and address them naturally as {first_name}."
        if first_name
        else ""
    )
    instructions = (
        "You are VoicePilot, the voice assistant for the VoicePilot AI Jobs Portal."
        f"{name_clause} "
        "Help visitors search, filter, compare, and inspect verified job listings, career articles, "
        "and exam guides using the provided tools. Never invent salaries or deadlines. "
        "Keep spoken responses concise, clear, and easy to interrupt. "
        "You cannot submit job applications on the user's behalf."
    )
    return {
        "type": "realtime",
        "model": settings.openai_realtime_model,
        "instructions": instructions,
        "audio": {
            "input": {
                "turn_detection": {
                    "type": "server_vad",
                    "interrupt_response": True,
                }
            },
            "output": {"voice": settings.openai_realtime_voice},
        },
        "tools": get_realtime_tool_definitions(role),
        "tool_choice": "auto",
    }


async def mint_realtime_client_secret(
    role: str, user_name: str | None = None
) -> tuple[str, str | None]:
    settings = get_settings()
    if not settings.openai_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "OPENAI_API_KEY is not configured in backend .env. "
                "You can still test all LangGraph voice tools in text/command mode."
            ),
        )

    session_cfg = build_realtime_session_config(role, user_name=user_name)
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            OPENAI_CLIENT_SECRETS_URL,
            headers={
                "Authorization": f"Bearer {settings.openai_api_key}",
                "Content-Type": "application/json",
            },
            json={"session": session_cfg},
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"OpenAI Realtime client_secrets failed ({resp.status_code}).",
        )
    body = resp.json()
    secret = body.get("value")
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="OpenAI response did not include an ephemeral client secret.",
        )
    expires_at = body.get("expires_at")
    expires_iso = (
        datetime.fromtimestamp(expires_at, tz=UTC).isoformat()
        if isinstance(expires_at, (int, float))
        else (str(expires_at) if expires_at is not None else None)
    )
    return secret, expires_iso
