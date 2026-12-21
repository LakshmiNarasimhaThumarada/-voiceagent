from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_https_url(value: str) -> str:
    cleaned = value.strip()
    if not cleaned.startswith("https://"):
        raise ValueError("URL must start with https://")
    return cleaned


class AdminJobCreateIn(BaseModel):
    slug: str = Field(min_length=3, max_length=200, pattern=r"^[a-z0-9-]+$")
    category_slug: str = Field(min_length=2, max_length=80)
    title: str = Field(min_length=3, max_length=220)
    company_name: str = Field(min_length=2, max_length=180)
    sector: Literal["government", "private"]
    work_mode: Literal["onsite", "remote", "hybrid"]
    employment_type: Literal[
        "full_time", "part_time", "contract", "internship", "apprenticeship"
    ] = "full_time"
    location_city: str = Field(min_length=2, max_length=100)
    location_state: str = Field(min_length=2, max_length=100)
    location_country: str = Field(default="India", max_length=80)
    salary_min_lpa: Decimal | None = Field(default=None, ge=0)
    salary_max_lpa: Decimal | None = Field(default=None, ge=0)
    salary_display: str | None = Field(default=None, max_length=120)
    exp_min_years: Decimal = Field(default=Decimal("0.0"), ge=0)
    exp_max_years: Decimal | None = Field(default=None, ge=0)
    qualification_tags: list[str] = Field(default_factory=list, max_length=20)
    eligibility_summary: str = Field(min_length=5, max_length=2000)
    description_md: str = Field(min_length=10)
    responsibilities: list[str] = Field(default_factory=list)
    how_to_apply_md: str = Field(min_length=5)
    official_notification_url: str = Field(max_length=500)
    apply_url: str = Field(max_length=500)
    posted_date: date | None = None
    closing_date: date | None = None
    status: Literal["draft", "pending"] = "draft"

    @field_validator("official_notification_url", "apply_url")
    @classmethod
    def check_https(cls, v: str) -> str:
        return _validate_https_url(v)


class AdminJobUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=220)
    company_name: str | None = Field(default=None, min_length=2, max_length=180)
    work_mode: Literal["onsite", "remote", "hybrid"] | None = None
    location_city: str | None = Field(default=None, max_length=100)
    salary_min_lpa: Decimal | None = Field(default=None, ge=0)
    salary_max_lpa: Decimal | None = Field(default=None, ge=0)
    salary_display: str | None = Field(default=None, max_length=120)
    closing_date: date | None = None
    eligibility_summary: str | None = None
    description_md: str | None = None
    apply_url: str | None = None

    @field_validator("apply_url")
    @classmethod
    def check_optional_https(cls, v: str | None) -> str | None:
        return _validate_https_url(v) if v is not None else None


class AdminJobOut(BaseModel):
    id: UUID
    slug: str
    title: str
    company_name: str
    category_slug: str
    sector: str
    work_mode: str
    location_city: str
    closing_date: date | None
    status: str
    apply_url: str
    published_at: datetime | None
    updated_at: datetime


class AdminRejectIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class AdminArticleCreateIn(BaseModel):
    slug: str = Field(min_length=3, max_length=200, pattern=r"^[a-z0-9-]+$")
    title: str = Field(min_length=5, max_length=220)
    topic: Literal["interview", "resume", "roadmap", "fresher_advice", "career"]
    topic_label: str = Field(min_length=2, max_length=60)
    excerpt: str = Field(min_length=10, max_length=1000)
    sections_json: list[dict] = Field(default_factory=list)
    key_takeaways: list[str] = Field(default_factory=list)
    read_time_minutes: int = Field(default=5, ge=1, le=60)
    meta_description: str = Field(default="", max_length=300)
    status: Literal["draft", "pending", "published"] = "draft"


class AdminExamCreateIn(BaseModel):
    slug: str = Field(min_length=3, max_length=200, pattern=r"^[a-z0-9-]+$")
    title: str = Field(min_length=5, max_length=220)
    conducting_body: str = Field(min_length=2, max_length=180)
    category: str = Field(min_length=2, max_length=100)
    eligibility_text: str = Field(min_length=5)
    notification_date: date
    exam_date: date | None = None
    closing_date: date | None = None
    official_url: str = Field(max_length=500)
    summary: str = Field(min_length=10)
    highlights: list[str] = Field(default_factory=list)
    prep_steps: list[str] = Field(default_factory=list)
    status: Literal["draft", "pending", "published"] = "draft"

    @field_validator("official_url")
    @classmethod
    def check_https(cls, v: str) -> str:
        return _validate_https_url(v)


class AnalyticsSummaryOut(BaseModel):
    published_jobs: int
    pending_jobs: int
    draft_jobs: int
    expired_jobs: int
    expiring_tomorrow: int
    published_articles: int
    published_exams: int
    views_last_7_days: int
    apply_clicks_last_7_days: int
    total_users: int


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    report_type: str
    period_start: date
    period_end: date
    payload: dict
    created_at: datetime


class ConfirmationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    action_type: str
    target_entity_type: str
    target_entity_id: UUID | None
    before_snapshot: dict | None
    after_payload: dict
    summary_text: str
    status: str
    expires_at: datetime
    resolved_at: datetime | None
    created_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    actor_id: UUID | None
    actor_role: str
    action: str
    entity_type: str
    entity_id: UUID | None
    source: str
    diff_json: dict | None
    created_at: datetime
