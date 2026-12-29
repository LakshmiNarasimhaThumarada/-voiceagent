from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


class ApplicationCreateIn(BaseModel):
    job_slug: str = Field(min_length=2, max_length=200)
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=30)
    resume_url: str | None = Field(default=None, max_length=500)
    cover_note: str | None = Field(default=None, max_length=3000)
    confirmed: bool = Field(
        description="Explicit user confirmation that application details are accurate."
    )

    @field_validator("resume_url")
    @classmethod
    def check_resume_url(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not cleaned.startswith("https://"):
            raise ValueError("Resume URL must start with https://")
        return cleaned


class ApplicationOut(BaseModel):
    id: UUID
    job_id: UUID
    job_slug: str
    job_title: str
    company_name: str
    full_name: str
    email: str
    phone: str | None
    resume_url: str | None
    cover_note: str | None
    status: str
    applied_at: datetime
    updated_at: datetime


class ApplicationStatusUpdateIn(BaseModel):
    status: Literal["submitted", "under_review", "shortlisted", "rejected", "withdrawn"]
