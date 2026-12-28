from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field


class VoiceIntroOut(BaseModel):
    site_name: str
    transcript: str
    duration_seconds: int
    audio_url: str | None = None
    max_duration_seconds: int = 60


class VoiceSessionCreateOut(BaseModel):
    session_id: UUID
    role: str
    user_name: str | None = None
    welcome_message: str | None = None
    current_generation_id: int
    status: str
    created_at: datetime


class VoiceSessionStateOut(BaseModel):
    session_id: UUID
    role: str
    current_generation_id: int
    status: str
    ui_state_snapshot: dict[str, Any]
    recent_messages: list[dict[str, Any]]


class RealtimeTokenOut(BaseModel):
    client_secret: str
    expires_at: str | None
    webrtc_url: str
    model: str
    voice: str
    generation_id: int


class ToolExecuteIn(BaseModel):
    arguments: dict[str, Any] = Field(default_factory=dict)
    turn_id: UUID | None = None
    task_id: UUID | None = None
    generation_id: int | None = None
    call_id: str | None = None


class UICommandEnvelope(BaseModel):
    type: str
    session_id: str
    turn_id: str
    task_id: str
    generation_id: int
    ts: str
    payload: dict[str, Any]


class ToolExecuteOut(BaseModel):
    status: str  # completed | superseded | forbidden | error
    tool_name: str
    generation_id: int
    active_generation_id: int
    spoken_hint: str
    result_summary: str
    data: dict[str, Any] = Field(default_factory=dict)
    ui_commands: list[UICommandEnvelope] = Field(default_factory=list)


class CancelTaskIn(BaseModel):
    task_id: UUID | None = None
    reason: str = "user_barge_in"


class CancelTaskOut(BaseModel):
    session_id: UUID
    cancelled_task_id: str | None
    new_generation_id: int


class UtteranceIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    generation_id: int | None = None


class UtteranceOut(ToolExecuteOut):
    transcript: str
    provider: str

