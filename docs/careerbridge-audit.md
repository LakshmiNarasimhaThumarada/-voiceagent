# CareerBridge Website Audit (`careerbridgejobs.in`)

> [!IMPORTANT]
> **ARCHIVED (Pivot Notice — 2026-12-19):** VoicePilot has pivoted to a **standalone, voice-first AI Jobs Portal** backed by its own PostgreSQL database (Next.js + FastAPI + LangGraph + OpenAI Realtime GA). See [prd.md](prd.md), [architecture.md](architecture.md), [database-schema.md](database-schema.md), [api-contracts.md](api-contracts.md), and [roadmap.md](roadmap.md) for the active Phase 0 baseline. This file is retained only for reference.

> **Audit date:** 2026-12-19  
> **Scope:** Read-only external inspection of `https://careerbridgejobs.in/` (no login, no form submissions with personal data, no access to server-side PHP source or database).

## 1. Executive Summary

- **Platform type:** Server-rendered **PHP** website with clean URL rewriting for job detail pages (`/jobs/<slug>`).
- **Public JSON/XHR APIs:** **None observed** during page loads, searches, category filtering, or pagination. All navigation is full HTTP `GET` document rendering.
- **Recommended integration order for `CareerBridgeAdapter`:**
  1. **Dedicated read-only JSON API** (optional, fastest & cleanest if you own the PHP backend — proposed contract in [api-contracts.md](api-contracts.md#6-optional-careerbridge-read-only-php-json-api)).
  2. **`HTTPX` + HTML / JSON-LD parser** (works **immediately** with zero changes to CareerBridge; no headless browser needed for standard search/details).
  3. **Playwright fallback** (reserved for future JS-heavy adapters or pages that cannot be parsed over HTTP).
- **Anti-bot / Login wall:** None encountered; all inspected pages returned HTTP `200` directly. No Cloudflare challenge or CAPTCHA observed.

> **Important limitation:** External inspection cannot view CareerBridge's internal PHP files or SQL/database queries. If you have repository/hosting access to `careerbridgejobs.in`, inspect the `index.php` search query and `/jobs/<slug>` handler to confirm exact DB columns, indexes, and whether a read-only JSON endpoint can be added safely.

---

## 2. Homepage & Navigation Structure

- **Brand link:** `/index.php` (`CareerBridge`)
- **Main nav (`nav[aria-label="Main navigation"]`):**
  - `Home` (`/index.php`)
  - `Categories` (`/index.php#categories`)
  - `Latest Jobs` (`/index.php#latest-jobs`)
  - `About Us` (`/about.php`)
  - `Contact Us` (`/contact.php`)
- **Footer links:** `index.php`, `about.php`, `contact.php`, `index.php#categories`, `privacy-policy.php`, `terms.php`, `disclaimer.php`
  - *Minor site note:* Footer links on `/jobs/<slug>` use relative `href`s (e.g., `about.php`), which resolve under `/jobs/about.php`. Adapters should ignore footer links and normalize URLs strictly against `https://careerbridgejobs.in`.

### Search Form (`form.job-search`)

| Attribute / Element | Value |
| :--- | :--- |
| `action` | `/index.php` |
| `method` | `GET` |
| Keyword input | `<input type="search" id="job-search" name="search" placeholder="Search jobs, companies or locations...">` |
| Submit button | `<button type="submit">Search</button>` |
| Extra dropdowns | None (no `<select>` for location, job type, experience, or salary) |

### Supported Categories (8 exact values)

Links point to `/index.php?category=<urlencoded>#latest-jobs`:

1. `Government Jobs` (`?category=Government+Jobs#latest-jobs`)
2. `IT & Software` (`?category=IT+%26+Software#latest-jobs`)
3. `Banking` (`?category=Banking#latest-jobs`)
4. `Healthcare` (`?category=Healthcare#latest-jobs`)
5. `Engineering` (`?category=Engineering#latest-jobs`)
6. `Education` (`?category=Education#latest-jobs`)
7. `Internship` (`?category=Internship#latest-jobs`)
8. `Other Jobs` (`?category=Other+Jobs#latest-jobs`)

---

## 3. Search, Filter & Pagination Endpoints

All listing queries target `GET /index.php`:

| Use Case | Example URL |
| :--- | :--- |
| Default listing | `/index.php` |
| Keyword search | `/index.php?search=engineer` |
| Category filter | `/index.php?category=IT+%26+Software#latest-jobs` |
| Combined (verified **AND** semantics) | `/index.php?category=Engineering&search=project` |
| Pagination (**9 items/page**) | `/index.php?page=2`, `/index.php?search=engineer&page=2`, `/index.php?category=IT+%26+Software&page=2` |

- **Pagination control:** `nav[aria-label="Job listing pagination"]` with numbered `<a>` links, `aria-current="page"` on the active page, `Next →` link, and `Page X of Y` text.
- **No infinite scroll / Load More button.**

### Critical Adapter Guardrail (DOM Container Scoping)

On search and category pages, CareerBridge renders **two** card sections:

1. `section#latest-jobs.section.jobs-section` — **actual matching results** (may show `No active jobs found.`).
2. `section.section.jobs-section.suggested-jobs` ("More Job Opportunities") — **6 fallback cards**, rendered *below* pagination **even when the primary query returns 0 matches**.

> **Rule:** `CareerBridgeAdapter` MUST scope listing extraction strictly to `section#latest-jobs article`. Never use a generic `article` selector, or empty searches will hallucinate 6 unrelated jobs!

---

## 4. Job Card Fields (`section#latest-jobs article`)

| Field | Selector | Notes |
| :--- | :--- | :--- |
| Category badge | `.job-card-top .job-category` | Required |
| Job type badge | `.job-card-top .job-type` | Optional (observed: `Full Time`, `Apprenticeship`, `Contract`, `Internship`) |
| Title | `h3` | Required |
| Company | `.job-company` | Required |
| Experience | `.job-meta > span` starting with `💼` | Optional (e.g., `Freshers`, `8+ Years`) |
| Location | `.job-meta > span` starting with `📍` | Optional |
| Qualification | `.job-meta > span` starting with `🎓` | Optional |
| Salary / Stipend | `.job-meta > span` starting with `💰` | Optional |
| Deadline | `.job-last-date[aria-label="Application deadline"] > strong` | Often `Not specified` |
| Detail URL | `a.job-button[href]` | Pattern: `/jobs/<slug>` |
| Posted date | *(Not rendered on card)* | Available only inside detail-page JSON-LD (`datePosted`) |

---

## 5. Job Detail Page (`GET /jobs/<slug>`)

Inspected samples (both HTTP `200`):
- `https://careerbridgejobs.in/jobs/software-engineer-trainee-vivify-healthcare`
- `https://careerbridgejobs.in/jobs/computer-operator-and-programming-assistant-apprentice`

### Structured Data (`<script type="application/ld+json">`)

Present on detail pages (absent on homepage) with `@type: "JobPosting"`:

| JSON-LD Key | Observed Behavior |
| :--- | :--- |
| `@context`, `@type` | `schema.org` / `"JobPosting"` |
| `title` | Job title |
| `description` | Full description text/HTML |
| `url` | Canonical job URL |
| `hiringOrganization.name` | Company / organization name |
| `datePosted` | ISO-8601 UTC timestamp (e.g., `2026-12-08T23:46:03+00:00`) — **only source of posted date** |
| `employmentType` | Present on Full Time sample (`"FULL_TIME"`); omitted on Apprenticeship sample |
| `jobLocation.address` | `{ addressLocality, addressCountry }` |

### Visible HTML Sections

- **Header/Hero:** Breadcrumb (`Home › <Category> › <Title>`), category/type badges, `h1` (Title), `h2` (Company), `.job-meta`-style emoji chips, deadline box (`⏰ Last Date to Apply`), primary CTA `a.apply-button` (`target="_blank" rel="noopener noreferrer nofollow"`).
- **Main content (`<main>`):**
  - `h2` "Job Description" + `.job-description`
  - `.official-box` (`h2` "Official Notification" + `a.official-button`)
  - "How to Apply" + `a.apply-button-large`
- **Sidebar (`<aside>`):** `.sidebar-box > .info-row` (`<span>Label</span><strong>Value</strong>`) for `Company`, `Experience`, `Location`, `Category`, `Job Type`, `Qualification` (when present), `Salary`, and `Last Date` (`strong.deadline-text`).
- **Related section below:** "More Job Opportunities" (`<article>` cards — exclude from primary detail extraction).
- **Meta tags:** `viewport`, `description`, `robots` (`index, follow`), `<link rel="canonical">`.

---

## 6. Crawl Files, Third-Party Scripts & Constraints

- **`/robots.txt` (HTTP `200`):**
  ```text
  User-agent: *
  Allow: /
  Disallow: /admin/
  Disallow: /config/
  Sitemap: https://careerbridgejobs.in/sitemap.xml
  ```
- **`/sitemap.xml` (HTTP `200`):** Contains only **6 static URLs** (`/`, `/about.php`, `/contact.php`, `/privacy-policy.php`, `/terms.php`, `/disclaimer.php`). It does **not** list `/jobs/<slug>` URLs; discovery must paginate `/index.php?page=N`.
- **Third-party assets observed:** `/css/style.css`, Google AdSense (`pagead2.googlesyndication.com`, `googleads.g.doubleclick.net`).
- **Allowlist rule for worker:** Only request `https://careerbridgejobs.in/index.php`, `https://careerbridgejobs.in/jobs/<slug>`, and (if later deployed) `https://careerbridgejobs.in/api/v1/...`. Never request `/admin/` or `/config/`.

---

## 7. Implications for VoicePilot Adapter Design

1. **Multi-filter voice requests** (e.g., *"Full-time freshers IT jobs in Visakhapatnam under Banking/IT"*):
   - Send `category` (if matched to one of the 8 exact categories) and primary keyword/location via `search` to `GET /index.php`.
   - Apply structured **client-side post-filtering** inside `CareerBridgeAdapter` for `location`, `job_type`, `experience`, and `qualification` across fetched pages (with a configurable page cap, e.g., max 3–5 pages per search).
2. **Latency advantage:** Because CareerBridge is pure server-rendered HTML with JSON-LD on detail pages, `HTTPX` + `selectolax`/`BeautifulSoup` will respond in ~150–600 ms per page instead of 2–8 s in Playwright—ideal for real-time voice!
3. **Resilience:** Store HTML fixtures captured from real pages in `worker/tests/fixtures/` so parser regressions are caught in CI without hitting the live site.
4. **Future multi-site support:** Keep all CareerBridge selectors, categories, emoji chip parsing, and `section#latest-jobs` scoping isolated inside `worker/careerbridge/`.
5. **External apply links:** v1 is strictly read-only — VoicePilot surfaces and opens job detail URLs (`https://careerbridgejobs.in/jobs/<slug>`) and official notification/apply links for the user to inspect manually.
