from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.public import JobSummaryOut


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


class ProfileOut(BaseModel):
    user_id: UUID
    education_level: str | None
    experience_years: Decimal
    skills: list[str]
    preferred_location: str | None
    preferred_work_mode: str
    min_salary_lpa: Decimal | None
    wants_government: bool
    updated_at: datetime | None


class ProfileUpdateIn(BaseModel):
    education_level: str | None = Field(default=None, max_length=160)
    experience_years: Decimal = Field(default=Decimal("0.0"), ge=0, le=60)
    skills: list[str] = Field(default_factory=list, max_length=30)
    preferred_location: str | None = Field(default=None, max_length=120)
    preferred_work_mode: Literal["onsite", "remote", "hybrid", "any"] = "any"
    min_salary_lpa: Decimal | None = Field(default=None, ge=0, le=500)
    wants_government: bool = False


class SavedJobOut(BaseModel):
    saved_at: datetime
    job: JobSummaryOut


class JobEventIn(BaseModel):
    event_type: Literal["viewed", "apply_clicked", "official_notification_clicked"]


class JobEventOut(BaseModel):
    id: UUID
    job_id: UUID
    event_type: str
    created_at: datetime


class HistoryEventOut(BaseModel):
    id: UUID
    job_id: UUID
    job_slug: str
    job_title: str
    company_name: str
    event_type: str
    created_at: datetime


class VoiceSessionSummaryOut(BaseModel):
    id: UUID
    status: str
    created_at: datetime
    last_active_at: datetime


class SeekerHistoryOut(BaseModel):
    events: list[HistoryEventOut]
    voice_sessions: list[VoiceSessionSummaryOut]
