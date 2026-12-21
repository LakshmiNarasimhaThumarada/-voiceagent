"""Idempotent seed script for Phase 3 local development and testing.

Usage:
    python -m app.db.seed
"""

import asyncio
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Article, Category, ExamGuide, Job
from app.db.session import AsyncSessionLocal

SEED_CATEGORIES = [
    {
        "slug": "it-software",
        "name": "IT & Software",
        "description": "Software engineering, backend, cloud, QA, and data roles.",
        "display_order": 1,
    },
    {
        "slug": "banking",
        "name": "Banking",
        "description": "Probationary officer, clerk, analyst, and financial services roles.",
        "display_order": 2,
    },
    {
        "slug": "healthcare",
        "name": "Healthcare",
        "description": "Hospital operations, nursing, clinical research, and medical support.",
        "display_order": 3,
    },
    {
        "slug": "engineering",
        "name": "Engineering",
        "description": "Mechanical, civil, electrical, project engineering, and manufacturing.",
        "display_order": 4,
    },
    {
        "slug": "internships",
        "name": "Internships",
        "description": "Paid internships, graduate traineeships, and apprenticeships.",
        "display_order": 5,
    },
]


def _seed_jobs(today: date) -> list[dict]:
    now = datetime.now(UTC)
    return [
        {
            "slug": "junior-java-developer-fresher-hyderabad",
            "category_slug": "it-software",
            "title": "Junior Java Developer (Freshers)",
            "company_name": "Deccan Cloud Systems",
            "sector": "private",
            "work_mode": "remote",
            "employment_type": "full_time",
            "location_city": "Hyderabad",
            "location_state": "Telangana",
            "location_country": "India",
            "salary_min_lpa": Decimal("5.50"),
            "salary_max_lpa": Decimal("7.50"),
            "salary_display": "₹5.5 – 7.5 LPA",
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("1.0"),
            "qualification_tags": ["B.Tech", "MCA", "B.Sc CS", "Java", "Spring Boot"],
            "eligibility_summary": (
                "2024–2026 graduates in CS/IT or related fields with strong core Java, SQL, "
                "and REST API fundamentals."
            ),
            "description_md": (
                "Join the backend platform engineering team building reliable APIs and "
                "microservices used by enterprise HR and recruitment workflows.\n\n"
                "Freshers receive structured 6-week onboarding, pair programming, and clear "
                "technical progression paths."
            ),
            "responsibilities": [
                "Develop and maintain REST endpoints using Java 21 and Spring Boot.",
                "Write unit and integration tests using JUnit and PostgreSQL test containers.",
                "Collaborate with frontend engineers on typed OpenAPI contracts.",
            ],
            "how_to_apply_md": (
                "1. Review eligibility and update your GitHub or portfolio.\n"
                "2. Open the official careers portal link below.\n"
                "3. Submit your resume with Java/Spring Boot coursework or projects."
            ),
            "official_notification_url": "https://example.org/careers/deccan-cloud-java-fresher",
            "apply_url": "https://example.org/careers/deccan-cloud-java-fresher/apply",
            "posted_date": today - timedelta(days=2),
            "closing_date": today + timedelta(days=12),
            "status": "published",
            "published_at": now - timedelta(days=2),
        },
        {
            "slug": "python-backend-engineer-remote-india",
            "category_slug": "it-software",
            "title": "Python Backend Engineer (FastAPI)",
            "company_name": "Vayu Data Labs",
            "sector": "private",
            "work_mode": "remote",
            "employment_type": "full_time",
            "location_city": "Bengaluru",
            "location_state": "Karnataka",
            "location_country": "India",
            "salary_min_lpa": Decimal("9.00"),
            "salary_max_lpa": Decimal("14.00"),
            "salary_display": "₹9 – 14 LPA",
            "exp_min_years": Decimal("1.0"),
            "exp_max_years": Decimal("3.0"),
            "qualification_tags": ["B.Tech", "Any Graduate", "Python", "FastAPI", "PostgreSQL"],
            "eligibility_summary": (
                "1–3 years of production Python backend experience with async APIs, relational "
                "schemas, and Redis caching."
            ),
            "description_md": (
                "Vayu Data Labs builds real-time workflow orchestration products for distributed "
                "operations teams. 100% remote within India."
            ),
            "responsibilities": [
                "Design low-latency FastAPI services backed by PostgreSQL and SQLAlchemy.",
                "Implement Redis Streams workers and safe retry/idempotency logic.",
                "Monitor p95 latency and reliability with OpenTelemetry.",
            ],
            "how_to_apply_md": (
                "1. Prepare a concise resume highlighting backend APIs shipped.\n"
                "2. Apply via the official careers link."
            ),
            "official_notification_url": "https://example.org/careers/vayu-python-fastapi",
            "apply_url": "https://example.org/careers/vayu-python-fastapi/apply",
            "posted_date": today - timedelta(days=1),
            "closing_date": today + timedelta(days=18),
            "status": "published",
            "published_at": now - timedelta(days=1),
        },
        {
            "slug": "assistant-administrative-officer-state-board-2026",
            "category_slug": "banking",
            "title": "Assistant Administrative Officer (Recruitment 2026)",
            "company_name": "State Public Services Board",
            "sector": "government",
            "work_mode": "onsite",
            "employment_type": "full_time",
            "location_city": "Visakhapatnam",
            "location_state": "Andhra Pradesh",
            "location_country": "India",
            "salary_min_lpa": Decimal("6.20"),
            "salary_max_lpa": Decimal("8.80"),
            "salary_display": "Level 7 Pay Matrix (approx. ₹6.2 – 8.8 LPA)",
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("1.0"),
            "qualification_tags": ["Any Graduate", "Government Exam", "Typing"],
            "eligibility_summary": (
                "Recognized bachelor's degree with minimum 55% aggregate. Age 21–30 years "
                "(relaxations per official notification)."
            ),
            "description_md": (
                "Official direct recruitment notification for Assistant Administrative Officer "
                "vacancies across regional district offices."
            ),
            "responsibilities": [
                "Coordinate citizen service records and compliance documentation.",
                "Assist senior officers with budget tracking and scheduled reporting.",
            ],
            "how_to_apply_md": (
                "1. Download and read the official PDF notification.\n"
                "2. Complete registration before the closing date.\n"
                "3. Upload required documents and pay applicable fee."
            ),
            "official_notification_url": "https://example.org/notifications/spsb-aao-2026.pdf",
            "apply_url": "https://example.org/notifications/spsb-aao-2026/apply",
            "posted_date": today - timedelta(days=5),
            "closing_date": today + timedelta(days=4),
            "status": "published",
            "published_at": now - timedelta(days=5),
        },
        {
            "slug": "probationary-officer-digital-banking-2026",
            "category_slug": "banking",
            "title": "Probationary Officer — Digital Banking Track",
            "company_name": "National Cooperative Bank",
            "sector": "government",
            "work_mode": "onsite",
            "employment_type": "full_time",
            "location_city": "Hyderabad",
            "location_state": "Telangana",
            "location_country": "India",
            "salary_min_lpa": Decimal("7.40"),
            "salary_max_lpa": Decimal("10.20"),
            "salary_display": "₹7.4 – 10.2 LPA (CTC incl. allowances)",
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("1.0"),
            "qualification_tags": ["Any Graduate", "B.Com", "MBA", "Finance"],
            "eligibility_summary": "Graduates in any discipline from a recognized university.",
            "description_md": (
                "Scale digital onboarding, retail lending, and branch operations under a "
                "structured 12-month probationary training program."
            ),
            "responsibilities": [
                "Support branch credit appraisal and KYC compliance workflows.",
                "Guide customers through digital banking and mobile security features.",
            ],
            "how_to_apply_md": "Verify eligibility and submit the online exam application.",
            "official_notification_url": "https://example.org/banking/ncb-po-2026",
            "apply_url": "https://example.org/banking/ncb-po-2026/apply",
            "posted_date": today - timedelta(days=3),
            "closing_date": today + timedelta(days=1),
            "status": "published",
            "published_at": now - timedelta(days=3),
        },
        {
            "slug": "junior-electrical-project-engineer-chennai",
            "category_slug": "engineering",
            "title": "Junior Electrical Project Engineer",
            "company_name": "Coromandel Power & Infra",
            "sector": "private",
            "work_mode": "onsite",
            "employment_type": "full_time",
            "location_city": "Chennai",
            "location_state": "Tamil Nadu",
            "location_country": "India",
            "salary_min_lpa": Decimal("4.50"),
            "salary_max_lpa": Decimal("6.50"),
            "salary_display": "₹4.5 – 6.5 LPA",
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("2.0"),
            "qualification_tags": ["B.E. Electrical", "B.Tech EEE", "AutoCAD"],
            "eligibility_summary": (
                "B.E./B.Tech in Electrical/EEE with basic AutoCAD and substation safety."
            ),
            "description_md": (
                "Work with site project managers on industrial power distribution and QA checks."
            ),
            "responsibilities": [
                "Assist with load calculations and BOQ verification.",
                "Track vendor deliveries and daily installation reports.",
            ],
            "how_to_apply_md": "Apply directly via the official careers page.",
            "official_notification_url": "https://example.org/careers/coromandel-eee",
            "apply_url": "https://example.org/careers/coromandel-eee/apply",
            "posted_date": today - timedelta(days=4),
            "closing_date": today + timedelta(days=15),
            "status": "published",
            "published_at": now - timedelta(days=4),
        },
        {
            "slug": "clinical-data-associate-hyderabad-hybrid",
            "category_slug": "healthcare",
            "title": "Clinical Data Associate",
            "company_name": "Sahyadri Life Sciences",
            "sector": "private",
            "work_mode": "hybrid",
            "employment_type": "full_time",
            "location_city": "Hyderabad",
            "location_state": "Telangana",
            "location_country": "India",
            "salary_min_lpa": Decimal("4.20"),
            "salary_max_lpa": Decimal("5.80"),
            "salary_display": "₹4.2 – 5.8 LPA",
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("2.0"),
            "qualification_tags": ["B.Pharm", "M.Sc Life Sciences", "GCP", "Excel"],
            "eligibility_summary": (
                "B.Pharm, Pharm.D, or Life Sciences graduate with spreadsheet validation skills."
            ),
            "description_md": (
                "Support clinical trial data cleaning, query management, and regulatory readiness."
            ),
            "responsibilities": [
                "Review electronic case report forms for accuracy.",
                "Follow ICH-GCP documentation standards on active trials.",
            ],
            "how_to_apply_md": "Submit your application through the official careers portal.",
            "official_notification_url": "https://example.org/careers/sahyadri-clinical-data",
            "apply_url": "https://example.org/careers/sahyadri-clinical-data/apply",
            "posted_date": today - timedelta(days=2),
            "closing_date": today + timedelta(days=20),
            "status": "published",
            "published_at": now - timedelta(days=2),
        },
        {
            "slug": "frontend-react-internship-remote-paid",
            "category_slug": "internships",
            "title": "Frontend Engineering Intern (React & TypeScript)",
            "company_name": "Narmada Digital Studio",
            "sector": "private",
            "work_mode": "remote",
            "employment_type": "internship",
            "location_city": "Hyderabad",
            "location_state": "Telangana",
            "location_country": "India",
            "salary_min_lpa": Decimal("2.40"),
            "salary_max_lpa": Decimal("3.60"),
            "salary_display": "₹20,000 – ₹30,000 / month stipend",
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("0.0"),
            "qualification_tags": ["Students", "B.Tech", "React", "TypeScript", "Tailwind"],
            "eligibility_summary": (
                "Final-year students or recent graduates comfortable with React and TypeScript."
            ),
            "description_md": (
                "Six-month paid internship working on accessible web interfaces and design systems."
            ),
            "responsibilities": [
                "Build reusable accessible React/Next.js components.",
                "Write clean TypeScript props and respond to code reviews.",
            ],
            "how_to_apply_md": "Include links to 2 live demos or GitHub repos and apply.",
            "official_notification_url": "https://example.org/internships/narmada-react",
            "apply_url": "https://example.org/internships/narmada-react/apply",
            "posted_date": today - timedelta(days=1),
            "closing_date": today + timedelta(days=9),
            "status": "published",
            "published_at": now - timedelta(days=1),
        },
        {
            "slug": "staff-nurse-district-hospital-contract-2026",
            "category_slug": "healthcare",
            "title": "Staff Nurse — Regional Medical Hospital",
            "company_name": "Regional Health Services Directorate",
            "sector": "government",
            "work_mode": "onsite",
            "employment_type": "contract",
            "location_city": "Vijayawada",
            "location_state": "Andhra Pradesh",
            "location_country": "India",
            "salary_min_lpa": None,
            "salary_max_lpa": None,
            "salary_display": None,
            "exp_min_years": Decimal("0.0"),
            "exp_max_years": Decimal("2.0"),
            "qualification_tags": ["B.Sc Nursing", "GNM", "Registered Nurse"],
            "eligibility_summary": (
                "Valid State Nursing Council registration with B.Sc Nursing or GNM diploma."
            ),
            "description_md": (
                "Contractual recruitment notification for Staff Nurses in outpatient and emergency "
                "units. Exact pay per official annexure."
            ),
            "responsibilities": [
                "Deliver patient care aligned with hospital safety protocols.",
                "Maintain accurate shift handoff charts.",
            ],
            "how_to_apply_md": "Verify registration validity and review the official annexure.",
            "official_notification_url": "https://example.org/health/rhsd-staff-nurse-2026",
            "apply_url": "https://example.org/health/rhsd-staff-nurse-2026/apply",
            "posted_date": today - timedelta(days=3),
            "closing_date": today + timedelta(days=5),
            "status": "published",
            "published_at": now - timedelta(days=3),
        },
        {
            "slug": "qa-automation-engineer-playwright-pending",
            "category_slug": "it-software",
            "title": "QA Automation Engineer (Playwright)",
            "company_name": "Kaveri Fintech",
            "sector": "private",
            "work_mode": "hybrid",
            "employment_type": "full_time",
            "location_city": "Hyderabad",
            "location_state": "Telangana",
            "location_country": "India",
            "salary_min_lpa": Decimal("7.00"),
            "salary_max_lpa": Decimal("10.50"),
            "salary_display": "₹7.0 – 10.5 LPA",
            "exp_min_years": Decimal("1.0"),
            "exp_max_years": Decimal("3.0"),
            "qualification_tags": ["B.Tech", "Playwright", "TypeScript", "API Testing"],
            "eligibility_summary": "Pending editorial verification of official notification link.",
            "description_md": "Draft listing awaiting admin review before publishing.",
            "responsibilities": ["Automate critical onboarding flows with Playwright."],
            "how_to_apply_md": "Submit via official portal once verified.",
            "official_notification_url": "https://example.org/careers/kaveri-qa",
            "apply_url": "https://example.org/careers/kaveri-qa/apply",
            "posted_date": today,
            "closing_date": today + timedelta(days=14),
            "status": "pending",
            "published_at": None,
        },
    ]


SEED_ARTICLES = [
    {
        "slug": "fresher-java-backend-interview-roadmap-2026",
        "title": "A Practical Java Backend Interview Roadmap for Freshers (2026)",
        "topic": "roadmap",
        "topic_label": "Skill Roadmap",
        "excerpt": (
            "Focus on core Java collections, SQL joins, REST API design, and one deployed "
            "project you can defend clearly."
        ),
        "read_time_minutes": 7,
        "author_name": "Editorial Career Team",
        "meta_description": "Practical Java backend roadmap for freshers preparing in 2026.",
        "sections_json": [
            {
                "heading": "1. Master Core Java Before Frameworks",
                "body": [
                    "Be fluent in OOP principles, equals/hashCode, HashMap internals, and Streams.",
                    "Practice explaining trade-offs clearly instead of memorizing definitions.",
                ],
            },
            {
                "heading": "2. Write Clean SQL Without Guessing",
                "body": [
                    "Understand INNER vs. LEFT JOIN, indexing basics, and EXPLAIN ANALYZE.",
                ],
            },
        ],
        "key_takeaways": [
            "Prioritize fundamentals over memorizing buzzwords.",
            "Document schema decisions in your project README.",
        ],
    },
    {
        "slug": "how-to-read-government-job-notifications-without-missing-clauses",
        "title": "How to Read Government Job Notifications Without Missing Critical Clauses",
        "topic": "fresher_advice",
        "topic_label": "Fresher Guide",
        "excerpt": (
            "A 5-minute checklist for verifying age cutoffs, certificates, and official domains."
        ),
        "read_time_minutes": 5,
        "author_name": "Editorial Career Team",
        "meta_description": "Checklist for verifying government recruitment notifications safely.",
        "sections_json": [
            {
                "heading": "Verify the Official Domain First",
                "body": [
                    "Always cross-check recruitment PDFs directly on the conducting body's portal.",
                ],
            }
        ],
        "key_takeaways": [
            "Check exact reference dates for age and qualification cutoffs.",
            "Keep your final submitted acknowledgment and receipt.",
        ],
    },
]


def _seed_exams(today: date) -> list[dict]:
    return [
        {
            "slug": "state-public-services-aao-exam-guide-2026",
            "title": "State Public Services Board — AAO Recruitment Exam 2026",
            "conducting_body": "State Public Services Board",
            "category": "Administrative / State Govt",
            "eligibility_text": "Recognized Bachelor's degree (55%+), age 21–30 years",
            "notification_date": today - timedelta(days=5),
            "exam_date": today + timedelta(days=45),
            "closing_date": today + timedelta(days=4),
            "official_url": "https://example.org/notifications/spsb-aao-2026.pdf",
            "summary": "CBT pattern, negative marking rules, and a practical 6-week revision plan.",
            "highlights": [
                "Stage 1: Objective CBT covering Aptitude, Reasoning, English, and GK.",
                "Stage 2: Document verification and regional language check.",
            ],
            "prep_steps": [
                "Weeks 1–2: Complete syllabus mapping and revise core arithmetic.",
                "Weeks 3–6: Solve timed sectional and full-length CBT mocks.",
            ],
        },
        {
            "slug": "national-cooperative-bank-po-exam-guide-2026",
            "title": "National Cooperative Bank — PO Preliminary & Mains Guide",
            "conducting_body": "National Cooperative Bank",
            "category": "Banking Exams",
            "eligibility_text": "Graduate in any discipline from a recognized university",
            "notification_date": today - timedelta(days=3),
            "exam_date": today + timedelta(days=60),
            "closing_date": today + timedelta(days=1),
            "official_url": "https://example.org/banking/ncb-po-2026",
            "summary": "Prelims vs. Mains weightage, sectional timers, and banking awareness.",
            "highlights": [
                "Prelims qualifies for Mains; final merit combines Mains + Interview.",
            ],
            "prep_steps": [
                "Practice timed puzzles and concise monthly banking summaries.",
            ],
        },
    ]


async def seed_database(session: AsyncSession) -> dict[str, int]:
    created = {"categories": 0, "jobs": 0, "articles": 0, "exams": 0}
    today = date.today()
    now = datetime.now(UTC)

    cat_map: dict[str, Category] = {}
    for item in SEED_CATEGORIES:
        existing = await session.scalar(select(Category).where(Category.slug == item["slug"]))
        if existing is None:
            existing = Category(**item, is_active=True)
            session.add(existing)
            await session.flush()
            created["categories"] += 1
        cat_map[item["slug"]] = existing

    for raw in _seed_jobs(today):
        existing_job = await session.scalar(select(Job).where(Job.slug == raw["slug"]))
        if existing_job is None:
            cat_slug = raw.pop("category_slug")
            session.add(Job(category_id=cat_map[cat_slug].id, **raw))
            created["jobs"] += 1

    for raw in SEED_ARTICLES:
        existing_art = await session.scalar(select(Article).where(Article.slug == raw["slug"]))
        if existing_art is None:
            session.add(Article(**raw, status="published", published_at=now))
            created["articles"] += 1

    for raw in _seed_exams(today):
        existing_exam = await session.scalar(
            select(ExamGuide).where(ExamGuide.slug == raw["slug"])
        )
        if existing_exam is None:
            session.add(ExamGuide(**raw, status="published", published_at=now))
            created["exams"] += 1

    await session.commit()
    return created


async def main() -> None:
    async with AsyncSessionLocal() as session:
        counts = await seed_database(session)
        print(f"Seed complete: {counts}")


if __name__ == "__main__":
    asyncio.run(main())
