from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from urllib.parse import urlencode
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    ApplicationEvent,
    Job,
    JobApplication,
    SavedJob,
    SeekerProfile,
    User,
    VoiceSession,
)
from app.services.public_jobs import (
    compare_published_jobs,
    get_published_job_by_slug,
    list_published_articles,
    list_published_exams,
    search_published_jobs,
)

# Strict allowlist of internal Next.js portal routes reachable by voice navigation.
ALLOWED_PAGES: dict[str, str] = {
    "home": "/",
    "homepage": "/",
    "jobs": "/jobs",
    "latest_jobs": "/jobs",
    "government": "/jobs/government",
    "government_jobs": "/jobs/government",
    "private": "/jobs/private",
    "private_jobs": "/jobs/private",
    "it_software": "/jobs/it-software",
    "banking": "/jobs/banking",
    "healthcare": "/jobs/healthcare",
    "engineering": "/jobs/engineering",
    "internships": "/jobs/internships",
    "articles": "/articles",
    "exams": "/exams",
    "about": "/about",
    "contact": "/contact",
    "privacy_policy": "/privacy-policy",
    "terms": "/terms",
    "login": "/login",
    "register": "/register",
    "dashboard": "/dashboard",
    "profile": "/dashboard",
    "saved_jobs": "/dashboard",
}

VISITOR_TOOL_NAMES = {
    "navigate_to_page",
    "search_jobs",
    "get_job_details",
    "compare_jobs",
    "explain_job_match",
    "open_application_link",
    "prepare_job_application",
    "confirm_submit_application",
    "list_my_applications",
    "get_help_how_to_apply",
    "save_job",
    "list_saved_jobs",
    "read_article_or_exam",
}


def get_realtime_tool_definitions(role: str) -> list[dict[str, Any]]:
    """Returns OpenAI Realtime GA function-tool definitions scoped by caller role.

    Admin tools are injected ONLY for authenticated role='admin' sessions.
    """
    visitor_tools = [
        {
            "type": "function",
            "name": "navigate_to_page",
            "description": "Navigate the visitor to an allowed portal page.",
            "parameters": {
                "type": "object",
                "properties": {
                    "page": {
                        "type": "string",
                        "enum": sorted(ALLOWED_PAGES.keys()),
                    }
                },
                "required": ["page"],
            },
        },
        {
            "type": "function",
            "name": "search_jobs",
            "description": "Search and filter verified published job listings in PostgreSQL.",
            "parameters": {
                "type": "object",
                "properties": {
                    "q": {"type": "string"},
                    "category": {"type": "string"},
                    "sector": {"type": "string", "enum": ["government", "private"]},
                    "work_mode": {"type": "string", "enum": ["onsite", "remote", "hybrid"]},
                    "location": {"type": "string"},
                    "salary_min_lpa": {"type": "number"},
                    "freshers_only": {"type": "boolean"},
                    "qualification": {"type": "string"},
                    "closing_within_days": {"type": "integer"},
                    "sort": {
                        "type": "string",
                        "enum": ["latest", "closing_soon", "salary_desc"],
                    },
                },
            },
        },
        {
            "type": "function",
            "name": "get_job_details",
            "description": "Open a specific job by slug, UUID, or 1-based ordinal from recent results.",
            "parameters": {
                "type": "object",
                "properties": {
                    "job_ref": {"type": "string"},
                    "section": {"type": "string", "enum": ["eligibility", "apply"]},
                },
                "required": ["job_ref"],
            },
        },
        {
            "type": "function",
            "name": "compare_jobs",
            "description": "Compare 2 to 3 jobs side-by-side using slugs, UUIDs, or 1-based ordinals.",
            "parameters": {
                "type": "object",
                "properties": {
                    "job_refs": {
                        "type": "array",
                        "items": {"type": "string"},
                        "minItems": 2,
                        "maxItems": 3,
                    }
                },
                "required": ["job_refs"],
            },
        },
        {
            "type": "function",
            "name": "explain_job_match",
            "description": "Explain why a job matches or differs from the user's profile or criteria.",
            "parameters": {
                "type": "object",
                "properties": {
                    "job_ref": {"type": "string"},
                    "user_criteria": {"type": "string"},
                },
                "required": ["job_ref"],
            },
        },
        {
            "type": "function",
            "name": "open_application_link",
            "description": "Highlight/open the verified official https:// application URL (never submits).",
            "parameters": {
                "type": "object",
                "properties": {"job_ref": {"type": "string"}},
                "required": ["job_ref"],
            },
        },
        {
            "type": "function",
            "name": "prepare_job_application",
            "description": (
                "Prepare or update a pending in-portal job application with optional phone, "
                "resume_url, and cover_note. Asks the user to say 'confirm apply' before submitting."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "job_ref": {"type": "string"},
                    "phone": {"type": "string"},
                    "resume_url": {"type": "string"},
                    "cover_note": {"type": "string"},
                },
            },
        },
        {
            "type": "function",
            "name": "confirm_submit_application",
            "description": (
                "Submit the pending voice-prepared job application after the user explicitly "
                "confirms by voice (e.g., 'yes confirm apply' or 'submit my application'). "
                "If confirmed is false, cancels the pending application."
            ),
            "parameters": {
                "type": "object",
                "properties": {"confirmed": {"type": "boolean"}},
                "required": ["confirmed"],
            },
        },
        {
            "type": "function",
            "name": "list_my_applications",
            "description": "Read back the signed-in user's submitted job applications and statuses.",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "get_help_how_to_apply",
            "description": "Read application steps for a job or explain how applying works on the portal.",
            "parameters": {
                "type": "object",
                "properties": {"job_ref": {"type": "string"}},
            },
        },
        {
            "type": "function",
            "name": "save_job",
            "description": "Bookmark a job for signed-in seekers (prompts login for guests).",
            "parameters": {
                "type": "object",
                "properties": {"job_ref": {"type": "string"}},
                "required": ["job_ref"],
            },
        },
        {
            "type": "function",
            "name": "list_saved_jobs",
            "description": "Open the signed-in user's saved jobs dashboard.",
            "parameters": {"type": "object", "properties": {}},
        },
        {
            "type": "function",
            "name": "read_article_or_exam",
            "description": "Search published career articles or exam guides and navigate there.",
            "parameters": {
                "type": "object",
                "properties": {
                    "kind": {"type": "string", "enum": ["article", "exam"]},
                    "q": {"type": "string"},
                },
                "required": ["kind"],
            },
        },
    ]
    if role == "admin":
        from app.tools.admin import get_admin_realtime_tool_definitions

        return visitor_tools + get_admin_realtime_tool_definitions()
    return visitor_tools


def _make_cmd(
    cmd_type: str,
    *,
    session_id: UUID,
    turn_id: UUID,
    task_id: UUID,
    generation_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    return {
        "type": cmd_type,
        "session_id": str(session_id),
        "turn_id": str(turn_id),
        "task_id": str(task_id),
        "generation_id": generation_id,
        "ts": datetime.now(UTC).isoformat(),
        "payload": payload,
    }


async def _resolve_job_slug(
    db: AsyncSession, session: VoiceSession, ref: str
) -> str | None:
    cleaned = ref.strip()
    snapshot = session.ui_state_snapshot or {}
    recent_jobs: list[dict[str, Any]] = snapshot.get("last_jobs", [])

    # 1. Ordinal ("1", "2", "3", "second"...)
    ordinal_words = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5}
    idx: int | None = None
    if cleaned.isdigit():
        idx = int(cleaned)
    elif cleaned.lower() in ordinal_words:
        idx = ordinal_words[cleaned.lower()]
    if idx is not None and 1 <= idx <= len(recent_jobs):
        return str(recent_jobs[idx - 1]["slug"])

    # 2. Match UUID or slug inside recent_jobs
    for item in recent_jobs:
        if cleaned == str(item.get("id")) or cleaned == item.get("slug"):
            return str(item["slug"])

    # 3. Direct DB lookup by UUID or slug
    try:
        parsed_uuid = UUID(cleaned)
        job = await db.scalar(
            select(Job).where(Job.id == parsed_uuid, Job.status == "published")
        )
        return job.slug if job else None
    except ValueError:
        job = await db.scalar(
            select(Job).where(Job.slug == cleaned, Job.status == "published")
        )
        return job.slug if job else None


async def execute_visitor_tool(
    db: AsyncSession,
    *,
    session: VoiceSession,
    user: User | None,
    tool_name: str,
    arguments: dict[str, Any],
    turn_id: UUID,
    task_id: UUID,
    generation_id: int,
) -> dict[str, Any]:
    def cmd(cmd_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        return _make_cmd(
            cmd_type,
            session_id=session.id,
            turn_id=turn_id,
            task_id=task_id,
            generation_id=generation_id,
            payload=payload,
        )

    if tool_name == "navigate_to_page":
        key = str(arguments.get("page", "")).lower().strip()
        route = ALLOWED_PAGES.get(key)
        if not route:
            return {
                "status": "error",
                "spoken_hint": "I can't navigate to that page.",
                "result_summary": f"Disallowed or unknown page '{key}'.",
                "data": {},
                "ui_commands": [],
            }
        return {
            "status": "completed",
            "spoken_hint": f"Opening {key.replace('_', ' ')}.",
            "result_summary": f"Navigated to {route}.",
            "data": {"route": route},
            "ui_commands": [cmd("ui.navigate", {"route": route})],
        }

    if tool_name == "search_jobs":
        q = arguments.get("q")
        category = arguments.get("category")
        sector = arguments.get("sector")
        work_mode = arguments.get("work_mode")
        location = arguments.get("location")
        salary_raw = arguments.get("salary_min_lpa")
        salary_min = Decimal(str(salary_raw)) if salary_raw is not None else None
        freshers_only = bool(arguments.get("freshers_only", False))
        qualification = arguments.get("qualification")
        closing_days = arguments.get("closing_within_days")
        sort = arguments.get("sort", "latest")

        results = await search_published_jobs(
            db,
            q=q,
            category=category,
            sector=sector,
            work_mode=work_mode,
            location=location,
            salary_min_lpa=salary_min,
            freshers_only=freshers_only,
            qualification=qualification,
            closing_within_days=closing_days,
            sort=sort,
            limit=12,
        )

        # Persist minimal session snapshot so follow-up "second job" / "compare" works!
        snapshot = dict(session.ui_state_snapshot or {})
        snapshot["last_filters"] = {
            k: v for k, v in arguments.items() if v is not None and v != ""
        }
        snapshot["last_jobs"] = [
            {
                "id": str(item.id),
                "slug": item.slug,
                "title": item.title,
                "company_name": item.company_name,
            }
            for item in results.items[:12]
        ]
        session.ui_state_snapshot = snapshot
        session.last_active_at = datetime.now(UTC)
        await db.commit()

        # Build matching route URL for the Next.js page.
        base_route = "/jobs"
        if sector == "government":
            base_route = "/jobs/government"
        elif sector == "private":
            base_route = "/jobs/private"
        elif category in (
            "it-software",
            "banking",
            "healthcare",
            "engineering",
            "internships",
        ):
            base_route = f"/jobs/{category}"

        qp: dict[str, str] = {}
        if q:
            qp["q"] = str(q)
        if work_mode:
            qp["mode"] = str(work_mode)
        if location:
            qp["location"] = str(location)
        if salary_min is not None:
            qp["minSalary"] = str(salary_min)
        if freshers_only:
            qp["freshers"] = "1"
        if closing_days is not None:
            qp["closing"] = str(closing_days)
        route_with_qs = f"{base_route}?{urlencode(qp)}" if qp else base_route

        items_json = [item.model_dump(mode="json") for item in results.items]
        spoken = (
            f"I found {results.total} verified job"
            f"{'' if results.total == 1 else 's'}."
            + (
                f" Top match: {results.items[0].title} at {results.items[0].company_name}."
                if results.items
                else " Try loosening one of the filters."
            )
        )
        return {
            "status": "completed",
            "spoken_hint": spoken,
            "result_summary": spoken,
            "data": {"total": results.total, "items": items_json},
            "ui_commands": [
                cmd("ui.navigate", {"route": route_with_qs}),
                cmd("ui.set_filters", snapshot["last_filters"]),
                cmd(
                    "ui.render_jobs",
                    {
                        "jobs": items_json,
                        "total": results.total,
                        "applied_filters": snapshot["last_filters"],
                    },
                ),
            ],
        }

    if tool_name == "get_job_details":
        slug = await _resolve_job_slug(db, session, str(arguments.get("job_ref", "")))
        if not slug:
            return {
                "status": "error",
                "spoken_hint": "I couldn't find that job listing.",
                "result_summary": "Job reference did not match any published listing.",
                "data": {},
                "ui_commands": [],
            }
        if user is None:
            login_route = f"/login?next=/jobs/{slug}"
            msg = "Please sign in to view the full job details, eligibility, and application link."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"auth_required": True, "slug": slug},
                "ui_commands": [
                    cmd("ui.toast", {"level": "info", "message": "Sign in required for job details."}),
                    cmd("ui.navigate", {"route": login_route}),
                ],
            }
        detail = await get_published_job_by_slug(db, slug)
        assert detail is not None
        section = arguments.get("section")
        route = f"/jobs/{slug}" + ("#apply" if section == "apply" else "")
        salary_note = detail.salary_display or "Salary is not disclosed."
        summary = (
            f"{detail.title} at {detail.company_name} in {detail.location_city} "
            f"({detail.work_mode}). {detail.eligibility_summary} {salary_note}"
        )
        return {
            "status": "completed",
            "spoken_hint": summary,
            "result_summary": summary,
            "data": {"job": detail.model_dump(mode="json")},
            "ui_commands": [
                cmd("ui.open_job", {"slug": slug, "section": section}),
                cmd("ui.navigate", {"route": route}),
            ],
        }

    if tool_name == "compare_jobs":
        refs = arguments.get("job_refs", [])
        if not isinstance(refs, list) or not (2 <= len(refs) <= 3):
            return {
                "status": "error",
                "spoken_hint": "Please specify 2 or 3 jobs to compare.",
                "result_summary": "compare_jobs requires 2 to 3 job_refs.",
                "data": {},
                "ui_commands": [],
            }
        job_ids: list[UUID] = []
        for ref in refs:
            slug = await _resolve_job_slug(db, session, str(ref))
            if slug:
                row = await db.scalar(select(Job.id).where(Job.slug == slug))
                if row and row not in job_ids:
                    job_ids.append(row)
        if len(job_ids) < 2:
            return {
                "status": "error",
                "spoken_hint": "I need at least two valid published jobs to compare.",
                "result_summary": "Fewer than 2 valid job_refs resolved.",
                "data": {},
                "ui_commands": [],
            }
        compared = await compare_published_jobs(db, job_ids)
        compared_json = [c.model_dump(mode="json") for c in compared]
        titles = ", ".join(c.title for c in compared)
        summary = f"Comparing {len(compared)} jobs side by side: {titles}."
        return {
            "status": "completed",
            "spoken_hint": summary,
            "result_summary": summary,
            "data": {"jobs": compared_json},
            "ui_commands": [cmd("ui.compare_jobs", {"jobs": compared_json})],
        }

    if tool_name == "explain_job_match":
        slug = await _resolve_job_slug(db, session, str(arguments.get("job_ref", "")))
        if not slug:
            return {
                "status": "error",
                "spoken_hint": "I couldn't locate that job to evaluate.",
                "result_summary": "Job not found.",
                "data": {},
                "ui_commands": [],
            }
        if user is None:
            msg = "Please sign in to view job details and personalized match notes."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"auth_required": True, "slug": slug},
                "ui_commands": [cmd("ui.navigate", {"route": f"/login?next=/jobs/{slug}"})],
            }
        detail = await get_published_job_by_slug(db, slug)
        assert detail is not None
        notes: list[str] = []
        if user is not None:
            profile = await db.scalar(select(SeekerProfile).where(SeekerProfile.user_id == user.id))
            if profile:
                if (
                    profile.preferred_work_mode != "any"
                    and profile.preferred_work_mode == detail.work_mode
                ):
                    notes.append(f"Matches your preferred {detail.work_mode} work mode.")
                if profile.preferred_location and (
                    profile.preferred_location.lower() in detail.location_city.lower()
                ):
                    notes.append(f"Located in your preferred city ({detail.location_city}).")
                if profile.min_salary_lpa is not None:
                    if detail.salary_max_lpa is not None and (
                        detail.salary_max_lpa >= profile.min_salary_lpa
                    ):
                        notes.append(f"Meets your {profile.min_salary_lpa} LPA target.")
                    elif detail.salary_max_lpa is None:
                        notes.append("Salary is undisclosed in the official posting.")
                if profile.experience_years >= detail.exp_min_years:
                    notes.append("Your experience level meets the minimum requirement.")
        if not notes:
            notes.append(
                f"Eligibility: {detail.eligibility_summary} "
                f"(Work mode: {detail.work_mode}, Location: {detail.location_city})."
            )
        summary = f"Match check for {detail.title}: " + " ".join(notes)
        return {
            "status": "completed",
            "spoken_hint": summary,
            "result_summary": summary,
            "data": {"slug": slug, "match_notes": notes},
            "ui_commands": [],
        }

    if tool_name == "prepare_job_application":
        if user is None:
            msg = "Please sign in first to apply for this job."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"auth_required": True},
                "ui_commands": [cmd("ui.navigate", {"route": "/login"})],
            }

        snapshot = dict(session.ui_state_snapshot or {})
        pending = dict(snapshot.get("pending_application") or {})
        job_ref = arguments.get("job_ref")

        if job_ref:
            slug = await _resolve_job_slug(db, session, str(job_ref))
        else:
            slug = pending.get("job_slug")

        if not slug:
            return {
                "status": "error",
                "spoken_hint": "Which job would you like to apply for? Please say the job number or search first.",
                "result_summary": "No job specified or active.",
                "data": {},
                "ui_commands": [],
            }

        detail = await get_published_job_by_slug(db, slug)
        if not detail:
            return {
                "status": "error",
                "spoken_hint": "I couldn't find that published job.",
                "result_summary": "Job not found.",
                "data": {},
                "ui_commands": [],
            }

        already = await db.scalar(
            select(JobApplication).where(
                JobApplication.user_id == user.id,
                JobApplication.job_id == detail.id,
            )
        )
        if already is not None:
            msg = f"You have already applied for {detail.title}. Current status: {already.status}."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"already_applied": True, "status": already.status},
                "ui_commands": [cmd("ui.navigate", {"route": f"/jobs/{slug}#apply"})],
            }

        pending["job_id"] = str(detail.id)
        pending["job_slug"] = detail.slug
        pending["job_title"] = detail.title
        pending["full_name"] = user.full_name
        pending["email"] = user.email
        if arguments.get("phone"):
            pending["phone"] = str(arguments["phone"]).strip()
        if arguments.get("resume_url"):
            r_url = str(arguments["resume_url"]).strip()
            if r_url.startswith("https://"):
                pending["resume_url"] = r_url
        if arguments.get("cover_note"):
            pending["cover_note"] = str(arguments["cover_note"]).strip()

        snapshot["pending_application"] = pending
        session.ui_state_snapshot = snapshot
        session.last_active_at = datetime.now(UTC)
        await db.commit()

        extras = []
        if pending.get("phone"):
            extras.append(f"phone {pending['phone']}")
        if pending.get("cover_note"):
            extras.append("your cover note")
        if pending.get("resume_url"):
            extras.append("your resume link")
        extra_str = f" with {', '.join(extras)}" if extras else ""
        first_name = user.full_name.strip().split(" ")[0]
        msg = (
            f"Okay {first_name}, your application for {detail.title} is ready "
            f"using {user.full_name} and {user.email}{extra_str}. "
            "Say 'confirm apply' to submit, tell me any phone or cover note to add, "
            "or say 'cancel application' to stop."
        )
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"pending_application": pending},
            "ui_commands": [cmd("ui.navigate", {"route": f"/jobs/{slug}#apply"})],
        }

    if tool_name == "confirm_submit_application":
        if user is None:
            return {
                "status": "completed",
                "spoken_hint": "Please sign in first.",
                "result_summary": "Auth required.",
                "data": {"auth_required": True},
                "ui_commands": [cmd("ui.navigate", {"route": "/login"})],
            }
        snapshot = dict(session.ui_state_snapshot or {})
        pending = snapshot.get("pending_application")
        if not pending or not pending.get("job_id"):
            msg = "There is no pending application right now. Say 'apply to the first job' first."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {},
                "ui_commands": [],
            }

        if not arguments.get("confirmed"):
            snapshot.pop("pending_application", None)
            session.ui_state_snapshot = snapshot
            session.last_active_at = datetime.now(UTC)
            await db.commit()
            msg = "Okay, I cancelled the pending application. Nothing was submitted."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"cancelled": True},
                "ui_commands": [cmd("ui.toast", {"level": "info", "message": "Application cancelled."})],
            }

        job_id = UUID(str(pending["job_id"]))
        existing = await db.scalar(
            select(JobApplication).where(
                JobApplication.user_id == user.id,
                JobApplication.job_id == job_id,
            )
        )
        if existing is not None:
            snapshot.pop("pending_application", None)
            session.ui_state_snapshot = snapshot
            await db.commit()
            msg = f"You already applied for {pending['job_title']} (status: {existing.status})."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"already_applied": True},
                "ui_commands": [],
            }

        row = JobApplication(
            user_id=user.id,
            job_id=job_id,
            full_name=str(pending["full_name"]),
            email=str(pending["email"]).lower(),
            phone=pending.get("phone"),
            resume_url=pending.get("resume_url"),
            cover_note=pending.get("cover_note"),
            status="submitted",
        )
        db.add(row)
        snapshot.pop("pending_application", None)
        session.ui_state_snapshot = snapshot
        session.last_active_at = datetime.now(UTC)
        await db.commit()
        await db.refresh(row)

        first_name = user.full_name.strip().split(" ")[0]
        msg = (
            f"Done {first_name}! Your application for {pending['job_title']} has been submitted "
            "and saved to your account."
        )
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {"application_id": str(row.id), "status": row.status},
            "ui_commands": [
                cmd(
                    "ui.toast",
                    {"level": "success", "message": f"Applied to {pending['job_title']}!"},
                ),
                cmd("ui.navigate", {"route": "/dashboard"}),
            ],
        }

    if tool_name == "list_my_applications":
        if user is None:
            return {
                "status": "completed",
                "spoken_hint": "Please sign in to check your applications.",
                "result_summary": "Auth required.",
                "data": {"auth_required": True},
                "ui_commands": [cmd("ui.navigate", {"route": "/login"})],
            }
        stmt = (
            select(JobApplication, Job)
            .join(Job, JobApplication.job_id == Job.id)
            .where(JobApplication.user_id == user.id)
            .order_by(JobApplication.applied_at.desc())
            .limit(10)
        )
        rows = (await db.execute(stmt)).all()
        if not rows:
            msg = "You haven't submitted any applications yet."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"count": 0, "items": []},
                "ui_commands": [cmd("ui.navigate", {"route": "/dashboard"})],
            }
        summary_parts = [f"{job.title} ({app_row.status})" for app_row, job in rows[:3]]
        msg = (
            f"You have {len(rows)} application{'' if len(rows) == 1 else 's'}: "
            + ", ".join(summary_parts)
            + "."
        )
        return {
            "status": "completed",
            "spoken_hint": msg,
            "result_summary": msg,
            "data": {
                "count": len(rows),
                "items": [
                    {
                        "id": str(app_row.id),
                        "job_title": job.title,
                        "company_name": job.company_name,
                        "status": app_row.status,
                    }
                    for app_row, job in rows
                ],
            },
            "ui_commands": [cmd("ui.navigate", {"route": "/dashboard"})],
        }

    if tool_name == "open_application_link":
        slug = await _resolve_job_slug(db, session, str(arguments.get("job_ref", "")))
        if not slug:
            return {
                "status": "error",
                "spoken_hint": "I couldn't find that job's application link.",
                "result_summary": "Job not found.",
                "data": {},
                "ui_commands": [],
            }
        if user is None:
            msg = "Please sign in to access the official application link."
            return {
                "status": "completed",
                "spoken_hint": msg,
                "result_summary": msg,
                "data": {"auth_required": True, "slug": slug},
                "ui_commands": [cmd("ui.navigate", {"route": f"/login?next=/jobs/{slug}"})],
            }
        detail = await get_published_job_by_slug(db, slug)
        assert detail is not None
        if not detail.apply_url.startswith("https://"):
            return {
                "status": "error",
                "spoken_hint": "That external link failed our security check.",
                "result_summary": "Blocked non-HTTPS apply URL.",
                "data": {},
                "ui_commands": [],
            }
        db.add(
            ApplicationEvent(
                user_id=user.id if user else None,
                job_id=detail.id,
                event_type="apply_clicked",
            )
        )
        await db.commit()
        summary = f"Ready to open the official application page for {detail.title}."
        return {
            "status": "completed",
            "spoken_hint": summary,
            "result_summary": summary,
            "data": {"url": detail.apply_url, "job_id": str(detail.id)},
            "ui_commands": [
                cmd(
                    "ui.open_external_url",
                    {
                        "url": detail.apply_url,
                        "job_id": str(detail.id),
                        "label": f"Apply for {detail.title}",
                    },
                )
            ],
        }

    if tool_name == "get_help_how_to_apply":
        ref = arguments.get("job_ref")
        if ref:
            slug = await _resolve_job_slug(db, session, str(ref))
            if slug:
                detail = await get_published_job_by_slug(db, slug)
                if detail:
                    return {
                        "status": "completed",
                        "spoken_hint": detail.how_to_apply_md,
                        "result_summary": detail.how_to_apply_md,
                        "data": {"slug": slug},
                        "ui_commands": [cmd("ui.navigate", {"route": f"/jobs/{slug}#apply"})],
                    }
        text = (
            "Open any job listing, review the eligibility criteria, and click the verified "
            "official application link. VoicePilot never submits applications on your behalf."
        )
        return {
            "status": "completed",
            "spoken_hint": text,
            "result_summary": text,
            "data": {},
            "ui_commands": [],
        }

    if tool_name == "save_job":
        if user is None:
            return {
                "status": "completed",
                "spoken_hint": "Please sign in to save jobs to your dashboard.",
                "result_summary": "Guest redirected to login to save jobs.",
                "data": {"auth_required": True},
                "ui_commands": [
                    cmd("ui.toast", {"level": "info", "message": "Sign in to save jobs."}),
                    cmd("ui.navigate", {"route": "/login"}),
                ],
            }
        slug = await _resolve_job_slug(db, session, str(arguments.get("job_ref", "")))
        if not slug:
            return {
                "status": "error",
                "spoken_hint": "I couldn't find that job to save.",
                "result_summary": "Job not found.",
                "data": {},
                "ui_commands": [],
            }
        job = await db.scalar(select(Job).where(Job.slug == slug, Job.status == "published"))
        assert job is not None
        existing = await db.scalar(
            select(SavedJob).where(SavedJob.user_id == user.id, SavedJob.job_id == job.id)
        )
        if existing is None:
            db.add(SavedJob(user_id=user.id, job_id=job.id))
            await db.commit()
        return {
            "status": "completed",
            "spoken_hint": f"Saved {job.title} to your dashboard.",
            "result_summary": f"Saved {job.slug}.",
            "data": {"job_id": str(job.id)},
            "ui_commands": [
                cmd("ui.toast", {"level": "success", "message": f"Saved {job.title}."})
            ],
        }

    if tool_name == "list_saved_jobs":
        if user is None:
            return {
                "status": "completed",
                "spoken_hint": "Sign in to view your saved jobs.",
                "result_summary": "Guest redirected to login.",
                "data": {"auth_required": True},
                "ui_commands": [cmd("ui.navigate", {"route": "/login"})],
            }
        return {
            "status": "completed",
            "spoken_hint": "Opening your saved jobs dashboard.",
            "result_summary": "Navigated to /dashboard.",
            "data": {},
            "ui_commands": [cmd("ui.navigate", {"route": "/dashboard"})],
        }

    if tool_name == "read_article_or_exam":
        kind = str(arguments.get("kind", "article"))
        if kind == "exam":
            exams = await list_published_exams(db, limit=10)
            target = f"/exams/{exams[0].slug}" if exams else "/exams"
            spoken = f"Opening exam guides ({len(exams)} available)."
            return {
                "status": "completed",
                "spoken_hint": spoken,
                "result_summary": spoken,
                "data": {"count": len(exams)},
                "ui_commands": [cmd("ui.navigate", {"route": target})],
            }
        articles = await list_published_articles(db, limit=10)
        q_art = str(arguments.get("q", "")).lower().strip()
        match = next(
            (a for a in articles if q_art and q_art in a.title.lower()),
            articles[0] if articles else None,
        )
        target = f"/articles/{match.slug}" if match else "/articles"
        spoken = f"Opening {match.title}." if match else "Opening career articles."
        return {
            "status": "completed",
            "spoken_hint": spoken,
            "result_summary": spoken,
            "data": {"count": len(articles)},
            "ui_commands": [cmd("ui.navigate", {"route": target})],
        }

    return {
        "status": "forbidden",
        "spoken_hint": "That action is not available.",
        "result_summary": f"Tool '{tool_name}' is not allowed for role '{session.role_snapshot}'.",
        "data": {},
        "ui_commands": [],
    }
