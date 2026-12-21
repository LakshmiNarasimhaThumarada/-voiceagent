from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class CategoryOut(BaseModel):
    id: UUID
    slug: str
    name: str
    description: str
    published_count: int


class JobSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    slug: str
    title: str
    company_name: str
    category_slug: str
    category_name: str
    sector: str
    work_mode: str
    employment_type: str
    location_city: str
    location_state: str
    location_country: str
    salary_min_lpa: Decimal | None
    salary_max_lpa: Decimal | None
    salary_display: str | None
    exp_min_years: Decimal
    exp_max_years: Decimal | None
    qualification_tags: list[str]
    eligibility_summary: str
    posted_date: date
    closing_date: date | None
    status: str


class JobDetailOut(JobSummaryOut):
    description_md: str
    responsibilities: list[str]
    how_to_apply_md: str
    official_notification_url: str
    apply_url: str
    json_ld: dict


class PaginatedJobsOut(BaseModel):
    items: list[JobSummaryOut]
    total: int
    page: int
    limit: int
    total_pages: int


class ArticleSection(BaseModel):
    heading: str
    body: list[str]


class ArticleSummaryOut(BaseModel):
    id: UUID
    slug: str
    title: str
    topic: str
    topic_label: str
    excerpt: str
    read_time_minutes: int
    author_name: str
    published_at: datetime | None


class ArticleDetailOut(ArticleSummaryOut):
    sections: list[ArticleSection]
    key_takeaways: list[str]
    meta_description: str


class ExamGuideOut(BaseModel):
    id: UUID
    slug: str
    title: str
    conducting_body: str
    category: str
    eligibility_text: str
    notification_date: date
    exam_date: date | None
    closing_date: date | None
    official_url: str
    summary: str
    highlights: list[str]
    prep_steps: list[str]


class ContactCreateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    subject: str = Field(min_length=2, max_length=160)
    message: str = Field(min_length=5, max_length=4000)


class ContactCreateOut(BaseModel):
    id: UUID
    status: str
    message: str


class SitemapItem(BaseModel):
    slug: str
    lastmod: datetime | None


class SitemapDataOut(BaseModel):
    jobs: list[SitemapItem]
    articles: list[SitemapItem]
    exams: list[SitemapItem]
