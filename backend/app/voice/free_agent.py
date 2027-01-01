"""Free-tier natural-language intent router (Groq -> Gemini -> deterministic fallback).

Translates a spoken transcript from the browser Web Speech API into a typed tool call
that is then executed through the EXACT same RBAC-checked, generation_id-fenced
LangGraph graph used by OpenAI Realtime.
"""

import base64
import json
import re
from typing import Any

import httpx

from app.core.config import get_settings
from app.tools.visitor import get_realtime_tool_definitions

# Shared persistent keep-alive HTTP client avoids repeated TCP/TLS handshakes (saves 300-700ms/call!).
_SHARED_HTTP_CLIENT: httpx.AsyncClient | None = None


def _get_http_client() -> httpx.AsyncClient:
    global _SHARED_HTTP_CLIENT
    if _SHARED_HTTP_CLIENT is None or _SHARED_HTTP_CLIENT.is_closed:
        _SHARED_HTTP_CLIENT = httpx.AsyncClient(
            timeout=httpx.Timeout(12.0, connect=3.5),
            limits=httpx.Limits(max_keepalive_connections=12, max_connections=24),
        )
    return _SHARED_HTTP_CLIENT

SYSTEM_PROMPT = """You are VoicePilot, the friendly real-time voice assistant for the VoicePilot AI Jobs Portal.
Given a user's spoken request, respond ONLY with a raw JSON object (no markdown fences):
{
  "tool_name": "<exact tool name from the list, OR 'chat' for normal conversation/questions>",
  "arguments": { ... },
  "reply": "<helpful, concise 1-2 sentence spoken answer>"
}
Rules:
- For greetings ("hi", "hello", "hey"), questions about yourself ("who are you?", "what can you do?"), career questions, or casual conversation that doesn't need a specific job search/navigation: set tool_name="chat", arguments={}, and write a warm, helpful spoken reply.
- ONLY call navigate_to_page({"page":"home"}) when the user EXPLICITLY says "go to homepage", "open home", or "take me home".
- NEVER treat "work from home" or "WFH" as homepage — treat it as search_jobs({"work_mode":"remote"})!
- For "Java developer jobs for freshers": tool_name="search_jobs", arguments={"q":"Java","freshers_only":true}.
- For "remote jobs in Hyderabad": tool_name="search_jobs", arguments={"work_mode":"remote","location":"Hyderabad"}.
- For "salaries above 5 LPA": tool_name="search_jobs", arguments={"salary_min_lpa":5}.
- For "government jobs closing this week": tool_name="search_jobs", arguments={"sector":"government","closing_within_days":7}.
- For "open/explain the first/second job": tool_name="get_job_details", arguments={"job_ref":"1" or "2"}.
- For "compare these jobs": tool_name="compare_jobs", arguments={"job_refs":["1","2"]}.
- For "apply for this job" / "apply to the first job" (or adding phone/resume/cover note to a pending application): tool_name="prepare_job_application", arguments={"job_ref":"1", "phone"?: "...", "resume_url"?: "...", "cover_note"?: "..."}.
- For "confirm apply" / "yes submit my application" / "submit it": tool_name="confirm_submit_application", arguments={"confirmed": true}.
- For "cancel application" / "do not submit": tool_name="confirm_submit_application", arguments={"confirmed": false}.
- For "show my applications" / "check application status": tool_name="list_my_applications", arguments={}.
- For "open external application link": tool_name="open_application_link", arguments={"job_ref":"1"}.
- For "open government job section" / "go to government jobs": tool_name="navigate_to_page", arguments={"page":"government"}.
- For "open private / IT & software / banking / healthcare / engineering / internship section": tool_name="navigate_to_page" with matching page ("private", "it_software", "banking", "healthcare", "engineering", "internships").
- For navigating other pages (jobs, articles, exams, about, contact, privacy_policy, terms, dashboard, profile, saved_jobs, login): tool_name="navigate_to_page".
- Never invent specific jobs, salaries, or deadlines that you haven't searched yet.
- Output raw JSON only."""


def _parse_json_decision(raw_text: str) -> tuple[str, dict[str, Any], str] | None:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.IGNORECASE).strip()
    try:
        obj = json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if not match:
            return None
        try:
            obj = json.loads(match.group(0))
        except json.JSONDecodeError:
            return None
    tool_name = str(obj.get("tool_name", "")).strip()
    args = obj.get("arguments")
    reply = str(obj.get("reply", "")).strip()
    if not tool_name or not isinstance(args, dict):
        return None
    return tool_name, args, reply


def _tool_summary_text(role: str) -> str:
    defs = get_realtime_tool_definitions(role)
    return "\n".join(f"- {d['name']}: {d['description']}" for d in defs)


async def _call_groq(
    text: str, role: str, user_name: str | None = None
) -> tuple[str, dict[str, Any], str] | None:
    settings = get_settings()
    if not settings.groq_api_key:
        return None
    first_name = (user_name or "").strip().split(" ")[0] if user_name else ""
    user_ctx = (
        f"\n\nLogged-in user's name: {first_name}. Address them warmly by name ({first_name}) in your spoken reply."
        if first_name
        else ""
    )
    prompt = f"{SYSTEM_PROMPT}{user_ctx}\n\nAvailable tools:\n{_tool_summary_text(role)}"
    model_name = settings.groq_model
    is_reasoning_model = "gpt-oss" in model_name.lower() or "r1" in model_name.lower()
    payload: dict[str, Any] = {
        "model": model_name,
        "temperature": 0,
        "max_tokens": 320 if is_reasoning_model else 180,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": prompt},
            {"role": "user", "content": text},
        ],
    }
    if is_reasoning_model:
        # Prevents gpt-oss-20b from wasting 2-4s on hidden reasoning tokens!
        payload["reasoning_effort"] = "low"

    client = _get_http_client()
    resp = await client.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {settings.groq_api_key}",
            "Content-Type": "application/json",
        },
        json=payload,
    )
    if resp.status_code == 400 and ("response_format" in resp.text or "reasoning_effort" in resp.text):
        # Retry cleanly for any Groq model that does not support optional flags
        payload.pop("reasoning_effort", None)
        payload.pop("response_format", None)
        resp = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.groq_api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
    if resp.status_code >= 400:
        return None
    content = resp.json()["choices"][0]["message"]["content"]
    return _parse_json_decision(str(content))


async def _call_gemini(
    text: str, role: str, user_name: str | None = None
) -> tuple[str, dict[str, Any], str] | None:
    settings = get_settings()
    if not settings.gemini_api_key:
        return None
    first_name = (user_name or "").strip().split(" ")[0] if user_name else ""
    user_ctx = (
        f"\n\nLogged-in user's name: {first_name}. Address them warmly by name ({first_name}) in your spoken reply."
        if first_name
        else ""
    )
    prompt = f"{SYSTEM_PROMPT}{user_ctx}\n\nAvailable tools:\n{_tool_summary_text(role)}\n\nUser request: {text}"
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent"
    )
    client = _get_http_client()
    resp = await client.post(
        url,
        headers={
            "x-goog-api-key": settings.gemini_api_key,
            "Content-Type": "application/json",
        },
        json={
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0, "maxOutputTokens": 180},
        },
    )
    if resp.status_code >= 400:
        return None
    candidates = resp.json().get("candidates") or []
    if not candidates:
        return None
    parts = candidates[0].get("content", {}).get("parts") or []
    raw_text = "".join(str(p.get("text", "")) for p in parts)
    return _parse_json_decision(raw_text)


def _rule_based_fallback(
    text: str, role: str, user_name: str | None = None
) -> tuple[str, dict[str, Any], str]:
    low = text.lower().strip()
    first_name = (user_name or "").strip().split(" ")[0] if user_name else ""
    hi_prefix = f"Hi {first_name}!" if first_name else "Hi!"

    if role == "admin":
        if "pending" in low:
            return "admin_list_pending_jobs", {}, "Checking pending job posts."
        if "expir" in low:
            return "admin_list_expiring_jobs", {"days": 1}, "Checking jobs expiring soon."
        if "stat" in low or "traffic" in low:
            return "admin_get_traffic_stats", {}, "Loading website traffic statistics."
        if "report" in low:
            return "admin_generate_weekly_report", {}, "Generating weekly report."

    if "article" in low:
        return "read_article_or_exam", {"kind": "article"}, "Opening career articles."
    if "exam" in low:
        return "read_article_or_exam", {"kind": "exam"}, "Opening exam guides."
    if "compare" in low:
        return "compare_jobs", {"job_refs": ["1", "2"]}, "Comparing the top two jobs."
    if "confirm apply" in low or "submit application" in low or "submit my application" in low or low in ("yes submit", "yes confirm", "confirm"):
        return "confirm_submit_application", {"confirmed": True}, "Submitting your confirmed application."
    if "cancel application" in low or "cancel apply" in low:
        return "confirm_submit_application", {"confirmed": False}, "Cancelling your pending application."
    if "my applications" in low or "application status" in low:
        return "list_my_applications", {}, "Checking your submitted applications."
    if "phone" in low or "cover note" in low or "resume" in low:
        args_upd: dict[str, Any] = {}
        phone_m = re.search(r"(\+?\d[\d\s-]{8,14}\d)", text)
        if phone_m:
            args_upd["phone"] = phone_m.group(1).strip()
        url_m = re.search(r"(https://\S+)", text)
        if url_m:
            args_upd["resume_url"] = url_m.group(1).strip()
        if "cover note" in low or "note" in low:
            note_part = re.split(r"cover note|note", text, maxsplit=1, flags=re.IGNORECASE)
            if len(note_part) == 2 and note_part[1].strip():
                args_upd["cover_note"] = note_part[1].lstrip(": ").strip()
        return "prepare_job_application", args_upd, "Updating your pending application."
    if "apply" in low:
        ref = "2" if ("second" in low or " 2" in low) else "1"
        if "external" in low or "link" in low:
            return "open_application_link", {"job_ref": ref}, "Opening the official application link."
        return "prepare_job_application", {"job_ref": ref}, f"Preparing your application for job {ref}."
    if "explain" in low or "detail" in low or "eligib" in low:
        ref = "2" if ("second" in low or " 2" in low) else "1"
        return "get_job_details", {"job_ref": ref}, f"Opening details for job {ref}."
    if "saved" in low:
        return "list_saved_jobs", {}, "Opening saved jobs."
    if "save" in low:
        return "save_job", {"job_ref": "1"}, "Saving the job."
    if any(g in low for g in ("hello", "hi ", "hey ", "good morning", "good evening", "who are you", "what can you do")) or low in ("hi", "hello", "hey"):
        return (
            "chat",
            {},
            f"{hi_prefix} I am VoicePilot, your AI jobs assistant. Ask me to find Java jobs for freshers, remote roles in Hyderabad, government jobs closing this week, or career articles!",
        )
    if "work from home" in low or "wfh" in low:
        return "search_jobs", {"work_mode": "remote"}, "Searching remote work-from-home jobs."
    if "go to home" in low or "open home" in low or "homepage" in low:
        return "navigate_to_page", {"page": "home"}, "Going to the homepage."

    # Explicit "open / go to <section>" navigation shortcuts
    if any(verb in low for verb in ("open ", "go to ", "show ", "take me to ")) and (
        "section" in low or "page" in low or "tab" in low or "category" in low
    ):
        section_map = [
            (("government", "govt", "govenment"), "government", "Opening the Government Jobs section."),
            (("private",), "private", "Opening the Private Jobs section."),
            (("it ", "software", "it&"), "it_software", "Opening the IT and Software Jobs section."),
            (("banking", "bank"), "banking", "Opening the Banking Jobs section."),
            (("healthcare", "health", "medical", "nursing"), "healthcare", "Opening the Healthcare Jobs section."),
            (("engineering", "engineer"), "engineering", "Opening the Engineering Jobs section."),
            (("internship", "intern"), "internships", "Opening the Internships section."),
            (("article", "blog", "guide"), "articles", "Opening the Career Articles section."),
            (("exam",), "exams", "Opening the Exam Notifications section."),
            (("about",), "about", "Opening About Us."),
            (("contact",), "contact", "Opening Contact Us."),
            (("privacy",), "privacy_policy", "Opening Privacy Policy."),
            (("terms",), "terms", "Opening Terms and Conditions."),
            (("dashboard", "profile"), "dashboard", "Opening your dashboard."),
            (("saved",), "saved_jobs", "Opening your saved jobs."),
        ]
        for keywords, page_key, msg in section_map:
            if any(kw in low for kw in keywords):
                return "navigate_to_page", {"page": page_key}, msg

    args: dict[str, Any] = {}
    if "government" in low or "govt" in low:
        args["sector"] = "government"
    elif "private" in low:
        args["sector"] = "private"
    if "remote" in low:
        args["work_mode"] = "remote"
    elif "hybrid" in low:
        args["work_mode"] = "hybrid"
    if "fresher" in low:
        args["freshers_only"] = True
    if "week" in low or "closing" in low:
        args["closing_within_days"] = 7

    sal_match = re.search(r"(\d+)\s*lpa", low)
    if sal_match:
        args["salary_min_lpa"] = float(sal_match.group(1))

    for city in ("hyderabad", "bengaluru", "bangalore", "chennai", "pune", "visakhapatnam", "vijayawada"):
        if city in low:
            args["location"] = "Bengaluru" if city == "bangalore" else city.title()
            break

    for kw in ("java", "python", "react", "nurse", "electrical", "mechanical", "banking", "intern"):
        if kw in low:
            args["q"] = kw.title()
            break

    return "search_jobs", args, "Searching verified jobs for you."


async def transcribe_audio_with_groq(
    audio_bytes: bytes,
    filename: str = "speech.webm",
    content_type: str = "audio/webm",
) -> str:
    """Transcribes user mic audio using Groq's free Whisper endpoint (whisper-large-v3-turbo)."""
    settings = get_settings()
    if not settings.groq_api_key:
        raise RuntimeError(
            "GROQ_API_KEY is not configured in backend .env. Add it and restart the backend."
        )
    if len(audio_bytes) < 16000:
        raise RuntimeError(
            "Recording was too short (<0.5s). Speak for at least 1–2 seconds before clicking Stop & Send."
        )
    # Detect actual format from magic bytes first so WAV is never mislabeled as WebM!
    head = audio_bytes[:12]
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        clean_mime, clean_ext = "audio/wav", "wav"
    elif head[:4] == b"\x1aE\xdf\xa3":
        clean_mime, clean_ext = "audio/webm", "webm"
    elif head[:4] == b"OggS":
        clean_mime, clean_ext = "audio/ogg", "ogg"
    else:
        clean_mime = content_type.split(";", 1)[0].strip().lower() or "audio/wav"
        clean_ext = (
            "m4a"
            if "mp4" in clean_mime
            else "ogg"
            if "ogg" in clean_mime
            else "wav"
            if "wav" in clean_mime
            else "webm"
        )
    clean_name = f"speech.{clean_ext}"

    try:
        client = _get_http_client()
        resp = await client.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {settings.groq_api_key}"},
            data={
                "model": "whisper-large-v3-turbo",
                "language": "en",
                "response_format": "text",
            },
            files={"file": (clean_name, audio_bytes, clean_mime)},
        )
    except httpx.HTTPError as exc:
        msg = f"Groq Whisper network/DNS error: {exc}"
        print(msg, flush=True)
        raise RuntimeError(msg) from exc
    if resp.status_code >= 400:
        msg = (
            f"Groq Whisper failed ({resp.status_code}, bytes={len(audio_bytes)}, "
            f"mime={clean_mime}, file={clean_name}, head={head.hex()}): {resp.text[:300]}"
        )
        print(msg, flush=True)
        raise RuntimeError(msg)
    return resp.text.strip()


async def transcribe_audio_with_gemini(
    audio_bytes: bytes,
    mime_type: str = "audio/wav",
) -> str:
    """Fallback native-audio transcription using Google Gemini (no Whisper needed)."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")
    clean_mime = mime_type.split(";", 1)[0].strip().lower() or "audio/wav"
    b64_audio = base64.b64encode(audio_bytes).decode("ascii")
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent"
    )
    try:
        client = _get_http_client()
        resp = await client.post(
            url,
            headers={
                "x-goog-api-key": settings.gemini_api_key,
                "Content-Type": "application/json",
            },
            json={
                "contents": [
                    {
                        "parts": [
                            {
                                "text": (
                                    "Transcribe the spoken English words from this audio clip. "
                                    "Return ONLY the exact transcript text, nothing else."
                                )
                            },
                            {
                                "inline_data": {
                                    "mime_type": clean_mime,
                                    "data": b64_audio,
                                }
                            },
                        ]
                    }
                ],
                "generationConfig": {"temperature": 0},
            },
        )
    except httpx.HTTPError as exc:
        msg = f"Gemini audio network/DNS error: {exc}"
        print(msg, flush=True)
        raise RuntimeError(msg) from exc
    if resp.status_code >= 400:
        msg = f"Gemini audio failed ({resp.status_code}): {resp.text[:250]}"
        print(msg, flush=True)
        raise RuntimeError(msg)
    candidates = resp.json().get("candidates") or []
    if not candidates:
        return ""
    parts = candidates[0].get("content", {}).get("parts") or []
    return "".join(str(p.get("text", "")) for p in parts).strip()


def _fast_path_intent(
    text: str, role: str, user_name: str | None = None
) -> tuple[str, dict[str, Any], str] | None:
    """Instant (<2ms) intent match for common commands — skips LLM round-trip entirely!"""
    low = re.sub(r"[.!?,]+$", "", text.lower().strip()).strip()
    first_name = (user_name or "").strip().split(" ")[0] if user_name else ""
    hi = f"Hi {first_name}!" if first_name else "Hi!"

    # Instant friendly small-talk & greetings
    if low in ("hi", "hello", "hey", "hii", "hi there", "hello there", "good morning", "good evening", "good afternoon"):
        return ("chat", {}, f"{hi} I'm right here. What jobs can I find for you today?")
    if low in ("how are you", "how are you doing", "what's up", "whats up"):
        return ("chat", {}, f"I'm doing great, {first_name or 'friend'}! Ready to hunt down some awesome jobs with you.")
    if low in ("who are you", "what is your name", "what can you do"):
        return ("chat", {}, f"I'm VoicePilot, your friendly job buddy! Ask me to search jobs, compare roles, open any section, or apply right here.")
    if low in ("thank you", "thanks", "thanks a lot", "thank you so much"):
        return ("chat", {}, f"Anytime, {first_name or 'friend'}! Let me know if you want to check more jobs.")
    if low in ("bye", "goodbye", "see you", "see you later", "ok bye", "okay bye"):
        return ("chat", {}, f"Bye {first_name or 'friend'}! Good luck, and tap me whenever you want to chat again.")

    # Instant application & workflow commands
    if low in ("confirm apply", "yes confirm apply", "submit my application", "yes submit", "confirm", "yes confirm"):
        return ("confirm_submit_application", {"confirmed": True}, "Submitting your confirmed application!")
    if low in ("cancel application", "cancel apply", "do not submit", "no cancel"):
        return ("confirm_submit_application", {"confirmed": False}, "Okay, I cancelled that pending application.")
    if "my applications" in low or "application status" in low:
        return ("list_my_applications", {}, "Checking your applications.")
    if "saved jobs" in low or low in ("show saved", "my saved jobs"):
        return ("list_saved_jobs", {}, "Opening your saved jobs.")
    if "compare" in low and ("job" in low or "first" in low or "two" in low):
        return ("compare_jobs", {"job_refs": ["1", "2"]}, "Comparing the top two jobs for you.")
    if re.search(r"\b(explain|details?|tell me about)\b.*\b(first|1st|one|1)\b", low):
        return ("get_job_details", {"job_ref": "1"}, "Opening details for the first job.")
    if re.search(r"\b(explain|details?|tell me about)\b.*\b(second|2nd|two|2)\b", low):
        return ("get_job_details", {"job_ref": "2"}, "Opening details for the second job.")
    if re.search(r"\bapply\b.*\b(first|1st|one|1)\b", low):
        return ("prepare_job_application", {"job_ref": "1"}, "Sure! Preparing your application for the first job.")
    if re.search(r"\bapply\b.*\b(second|2nd|two|2)\b", low):
        return ("prepare_job_application", {"job_ref": "2"}, "Sure! Preparing your application for the second job.")

    # Instant navigation commands (works with or without the word "section")
    if low in ("go to home", "open home", "go home", "take me home", "home", "homepage", "open homepage"):
        return ("navigate_to_page", {"page": "home"}, "Opening the homepage.")
    if any(verb in low for verb in ("open ", "go to ", "show ", "take me to ")) and len(low.split()) <= 6:
        for keywords, page_key, msg in (
            (("government", "govt", "govenment"), "government", "Opening Government Jobs."),
            (("private",), "private", "Opening Private Jobs."),
            (("it ", "software", "it&"), "it_software", "Opening IT and Software Jobs."),
            (("banking", "bank"), "banking", "Opening Banking Jobs."),
            (("healthcare", "health", "medical", "nursing"), "healthcare", "Opening Healthcare Jobs."),
            (("engineering", "engineer"), "engineering", "Opening Engineering Jobs."),
            (("internship", "intern"), "internships", "Opening Internships."),
            (("article", "guide", "blog"), "articles", "Opening Career Articles."),
            (("exam",), "exams", "Opening Exam Guides."),
            (("dashboard", "profile"), "dashboard", "Opening your dashboard."),
            (("saved",), "saved_jobs", "Opening your saved jobs."),
            (("about",), "about", "Opening About Us."),
            (("contact",), "contact", "Opening Contact Us."),
            (("all jobs", "latest jobs", "jobs page"), "jobs", "Opening all jobs."),
        ):
            if any(kw in low for kw in keywords):
                return ("navigate_to_page", {"page": page_key}, msg)

    # Instant straightforward job searches (short, unambiguous utterances)
    if len(low.split()) <= 8 and any(w in low for w in ("job", "jobs", "internship", "internships", "wfh", "work from home", "remote", "hiring")):
        if "work from home" in low or "wfh" in low or ("remote" in low and not any(c in low for c in ("hyderabad", "bangalore", "bengaluru", "chennai", "pune"))):
            s_args: dict[str, Any] = {"work_mode": "remote"}
            if "fresher" in low:
                s_args["freshers_only"] = True
            for kw in ("java", "python", "react", "developer", "data", "marketing"):
                if kw in low:
                    s_args["q"] = kw.title()
                    break
            return ("search_jobs", s_args, "Finding remote work-from-home jobs for you!")
        simple_args: dict[str, Any] = {}
        if "government" in low or "govt" in low or "govenment" in low:
            simple_args["sector"] = "government"
        elif "private" in low:
            simple_args["sector"] = "private"
        if "fresher" in low:
            simple_args["freshers_only"] = True
        if "week" in low or "closing" in low or "urgent" in low:
            simple_args["closing_within_days"] = 7
        for city in ("hyderabad", "bengaluru", "bangalore", "chennai", "pune", "visakhapatnam", "vijayawada"):
            if city in low:
                simple_args["location"] = "Bengaluru" if city == "bangalore" else city.title()
                break
        sal_m = re.search(r"(\d+)\s*lpa", low)
        if sal_m:
            simple_args["salary_min_lpa"] = float(sal_m.group(1))
        for kw in ("java", "python", "react", "nurse", "electrical", "mechanical", "banking", "intern"):
            if kw in low:
                simple_args["q"] = kw.title()
                break
        if simple_args:
            return ("search_jobs", simple_args, "Checking matching jobs for you right now!")

    if role == "admin":
        if "pending" in low and "job" in low:
            return ("admin_list_pending_jobs", {}, "Checking pending job posts.")
        if "expir" in low and "tomorrow" in low:
            return ("admin_list_expiring_jobs", {"days": 1}, "Checking jobs expiring tomorrow.")
        if "traffic" in low or "statistics" in low:
            return ("admin_get_traffic_stats", {}, "Loading traffic statistics.")
    return None


async def route_utterance(
    text: str, role: str, user_name: str | None = None
) -> tuple[str, dict[str, Any], str, str]:
    """Returns (tool_name, arguments, reply_hint, provider_used)."""
    # 1. Instant <2ms fast-path for unambiguous commands (eliminates 1.5–3s LLM latency!).
    fast = _fast_path_intent(text, role, user_name=user_name)
    if fast is not None:
        return fast[0], fast[1], fast[2], "fast"

    # 2. Natural-language / complex requests go to Groq -> Gemini -> rule fallback.
    for provider, fn in (("groq", _call_groq), ("gemini", _call_gemini)):
        try:
            decision = await fn(text, role, user_name=user_name)
            if decision is not None:
                return decision[0], decision[1], decision[2], provider
        except Exception:
            continue

    tool_name, args, reply = _rule_based_fallback(text, role, user_name=user_name)
    return tool_name, args, reply, "fallback"
