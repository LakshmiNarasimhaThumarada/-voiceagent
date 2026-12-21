# Product Requirements Document (PRD) — Voice-Controlled AI Jobs Portal

> **Status:** Phase 0 Baseline (v1.0)  
> **Working Name:** VoicePilot AI Jobs Portal *(brand name & domain configurable via env)*  
> **Core Principle:** A **voice-first, standalone, original-content jobs portal** where natural voice operates every core workflow—while typing, clicking, and traditional navigation always remain first-class alternatives.

---

## 1. Product Vision & Scope

Build a genuine, full-featured, SEO-ready Jobs & Career Guidance Portal backed by **our own PostgreSQL database**, powered by an **OpenAI Realtime API (WebRTC)** voice agent orchestrated by **LangGraph**.

- **Build order:** Build and verify the real portal (UI, database, REST APIs, admin panel, auth, SEO) **before** connecting voice control, so every voice command drives reliable, tested backend functionality.
- **No blind UI automation:** Voice tools call **typed FastAPI services** and emit **declarative UI commands** (e.g., `ui.navigate`, `ui.set_filters`, `ui.open_job`, `ui.compare_jobs`). They never blindly click DOM elements or execute arbitrary code.
- **Role-scoped safety:** Sensitive write actions (create, edit, publish, delete) always require **explicit human confirmation** (voice or button click) before committing.

---

## 2. User Roles & Permissions

| Role | Capabilities | Auth Required |
| :--- | :--- | :--- |
| **Guest (Anonymous Visitor)** | Browse/search/filter jobs, read job details, compare up to 3 jobs, explain eligibility, open official apply links, read articles & exam guides, use **read-only visitor voice commands** with isolated session state | No (signed anonymous session ID/cookie) |
| **Job Seeker** | Everything Guest can do + register/login, manage profile (skills, education, preferred location/mode/salary), save/unsave jobs, track clicked applications, view personalized match explanations & voice history | Yes (JWT / HttpOnly session) |
| **Administrator** | Everything above + create/edit/approve/publish/expire/delete jobs, manage categories, manage career articles & exam guides, view traffic/analytics & weekly reports, execute **confirmed Admin voice commands**, inspect audit logs | Yes (Admin RBAC role + MFA/re-auth ready) |

---

## 3. Complete Page Inventory (19 Core Pages)

### Public Discovery & Job Pages
1. **Homepage** (`/`) — Hero with voice-first prompt bar, quick categories, latest jobs, closing-soon highlights, featured career articles, exam updates.
2. **Latest Jobs** (`/jobs`) — Unified filterable search (keyword, category, location, work mode, salary LPA, experience, qualification, government/private, closing date) + comparison tray.
3. **Government Jobs** (`/jobs/government`)
4. **Private Jobs** (`/jobs/private`)
5. **IT & Software Jobs** (`/jobs/it-software`)
6. **Banking Jobs** (`/jobs/banking`)
7. **Healthcare Jobs** (`/jobs/healthcare`)
8. **Engineering Jobs** (`/jobs/engineering`)
9. **Internship Jobs** (`/jobs/internships`)
10. **Job Details** (`/jobs/[slug]`) — Full structured info, eligibility breakdown, salary (only when verified), deadline countdown, official notification/apply link, save/compare actions, `JobPosting` JSON-LD, "Ask VoicePilot about this job".

### Original Content & Trust Pages (SEO & AdSense Readiness)
11. **Career Articles** (`/articles` & `/articles/[slug]`) — Original interview prep, resume guides, skill roadmaps, fresher advice.
12. **Exam Notifications & Guides** (`/exams` & `/exams/[slug]`) — Government & competitive exam timelines, eligibility explainers, syllabus/prep resources.
13. **About Us** (`/about`)
14. **Contact Us** (`/contact`)
15. **Privacy Policy** (`/privacy-policy`)
16. **Terms and Conditions** (`/terms`)

### Accounts & Dashboards
17. **Login & Registration** (`/login`, `/register`)
18. **Job Seeker Dashboard** (`/dashboard`) — Profile, saved jobs, match preferences, recently viewed/applied links, conversation history.
19. **Admin Dashboard** (`/admin`) — Job CRUD & approval queue, expiring-soon filter, article/exam CMS, analytics & weekly reports, audit log, **pending confirmation queue**.

---

## 4. Key User Journeys

### A. Job Seeker Voice Journey
1. Visitor opens homepage → clicks **"Start Voice"** (satisfies browser autoplay/mic policy) → hears cached ≤60s welcome intro (interruptible immediately via barge-in).
2. Says *"Find Java developer jobs for freshers"* → agent calls `search_jobs`, UI navigates to `/jobs`, filters update visually, matching jobs render, agent summarizes top matches.
3. Refines: *"Only remote jobs in Hyderabad above 5 LPA"* → updates filters in DB query and UI.
4. Says *"Explain eligibility for the second job"* → opens `/jobs/[slug]` or detail panel and summarizes verified criteria.
5. Says *"Compare these three jobs"* → renders side-by-side comparison table across salary, location, work mode, experience, deadline, and qualification.
6. Says *"Save the first one and open the application page"* → saves (if logged in; prompts login cleanly if guest) and highlights/opens the verified official application URL.
7. Mid-response interruption (*"Actually, show government jobs closing this week"*) → stops playback immediately, increments `generation_id`, cancels prior work, drops stale results, executes new query.

### B. Admin Voice Journey (Two-Step Confirmed)
1. Admin authenticates and opens `/admin` → starts voice session (admin toolset unlocked server-side).
2. Says *"Show all pending job posts"* or *"Find jobs expiring tomorrow"* → displays filtered admin table immediately.
3. Says *"Show website traffic statistics"* or *"Generate a weekly jobs report"* → reads metrics from daily rollup tables / queues report generation.
4. Says *"Create a new job notification..."* or *"Update this job's application deadline to January 15"* → agent creates a **pending confirmation card** showing exact before/after diff.
5. Only after Admin confirms (by voice *"Confirm publish"* or clicking **Approve**) does FastAPI commit to PostgreSQL and record an `audit_logs` entry.

---

## 5. Voice-Control Capabilities Matrix

| Category | Example Commands | Role | Mutation / Gate |
| :--- | :--- | :--- | :--- |
| Navigation | "Go to homepage", "Open government jobs", "Open my profile", "How do I apply?" | Guest / Seeker / Admin | Read-only UI nav |
| Search & Filters | "Find Python jobs", "Only remote", "Salary above 5 LPA", "Closing this week" | Guest / Seeker / Admin | Read-only DB query |
| Job Details & Compare | "Explain this job", "Compare these three jobs", "Why does this match me?" | Guest / Seeker / Admin | Read-only |
| Apply Link | "Open the application page" | Guest / Seeker / Admin | Opens verified external URL (never submits) |
| Saved Jobs & Profile | "Save this job", "Show my saved jobs" | Seeker / Admin | Low-risk user-scoped write |
| Admin Queries & Reports | "Pending posts", "Expiring tomorrow", "Traffic stats", "Weekly report" | Admin only | Read-only (RBAC) |
| Admin Mutations | "Create job draft", "Update deadline", "Publish job", "Delete post" | Admin only | **Mandatory 2-step confirmation** |

---

## 6. Non-Functional Requirements

### Security & Privacy
- `OPENAI_API_KEY` stays strictly in backend secrets; frontend uses short-lived `ek_...` ephemeral tokens only.
- Server-side RBAC enforcement on **every** REST endpoint, WebSocket message, and LangGraph tool execution.
- HttpOnly, Secure (in prod), SameSite cookies; CSRF protection; bcrypt/Argon2 password hashing; parameterized SQLAlchemy queries only.
- External apply URL validation (`https://` allowlist/check; never open `javascript:` or internal hosts).
- Never log raw user audio, ephemeral tokens, passwords, or unredacted PII.

### Performance & Scalability
- Traditional REST search/filter queries: p95 < 200 ms on indexed PostgreSQL columns + `tsvector`.
- Initial concurrency target: **10+ simultaneous active voice sessions** (verified via automated concurrency + k6 load tests), horizontally scalable via stateless FastAPI + Redis.
- Interruption turnaround: client audio stops immediately on VAD barge-in; stale task results discarded via `generation_id` fencing.

### SEO, Accessibility & Google AdSense Readiness
- **Next.js SSR/SSG/ISR** delivers complete pre-rendered HTML for job pages, categories, articles, exam guides, and trust pages.
- Unique `<title>`, `<meta name="description">`, canonical URLs, Open Graph tags, dynamic `sitemap.xml`, `robots.txt`, and `schema.org/JobPosting` JSON-LD on published job pages.
- Strict content policy: original human-reviewed articles, verified job listings, no fabricated salaries, no empty/thin category pages, clear source attribution + official apply links, mobile-first layout, WCAG AA keyboard/screen-reader accessibility.
- *Disclaimer:* No architecture guarantees AdSense approval; final review is performed by Google on the live site and published content.

---

## 7. Out of Scope for v1

- Automated job-application submission to third-party sites.
- Unsupervised AI auto-publishing of jobs or auto-generated bulk articles.
- Cover-letter drafting / resume parsing (planned as future opt-in features).
- Native mobile apps (responsive web PWA-ready first).
