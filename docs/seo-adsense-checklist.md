# SEO & Google AdSense Readiness Checklist (Phase 9)

> **Important:** No architecture or checklist guarantees Google AdSense approval. Google reviews the live domain, original content quality, policy compliance, and real traffic before approving monetization.

## 1. Technical SEO (Implemented)
- [x] **Next.js SSR/SSG** delivering full HTML without requiring client-side JS to read jobs/articles.
- [x] Dynamic [`sitemap.ts`](../frontend/src/app/sitemap.ts) backed by `GET /api/v1/sitemap-data` (**published** records only — never `draft`, `pending`, or `expired`).
- [x] [`robots.ts`](../frontend/src/app/robots.ts) allowing public crawl while disallowing `/admin`, `/dashboard`, `/login`, `/register`, `/api/`.
- [x] Canonical URLs, OpenGraph, Twitter cards, and site-level `WebSite` + `SearchAction` JSON-LD in [`layout.tsx`](../frontend/src/app/layout.tsx).
- [x] `schema.org/JobPosting` JSON-LD on `/jobs/[slug]` detail pages (with `TELECOMMUTE` when remote, `validThrough` when closing date exists).
- [x] Custom helpful [`not-found.tsx`](../frontend/src/app/not-found.tsx) page (no soft-404 blank screens).
- [x] `fetchPopulatedCategories()` helper to hide empty categories from navigation.

## 2. Pre-Launch Content Quality (Required Before Applying for AdSense)
- [ ] Replace all `https://example.org/...` fixture links with **real, verified official employer & government URLs**.
- [ ] Publish at least **15–25 original, human-reviewed career articles & exam guides** (substantial depth, unique advice, zero auto-generated thin filler).
- [ ] Keep **zero empty category pages** linked in primary navigation.
- [ ] Verify **every job** shows honest salary (*"Not disclosed"* when unstated — never fabricated).
- [ ] Run the expiry sweep worker (`expire_jobs`) daily so expired jobs automatically leave `/jobs` and `sitemap.xml`.

## 3. Trust & Policy Pages
- [x] `/about` — editorial & verification standards.
- [x] `/contact` — working validated form persisted in PostgreSQL (`contact_messages`).
- [x] `/privacy-policy` — add your real domain, operator contact email, cookie/consent banner details, and AdSense disclosures before enabling ads.
- [x] `/terms` — clear disclaimer that VoicePilot is an informational portal (not a recruiter or government authority).

## 4. Verification Before Phase 11 Launch
- [ ] Inspect `/sitemap.xml` and `/robots.txt` on the live domain.
- [ ] Validate 2–3 job detail URLs in Google Rich Results Test (`JobPosting` schema).
- [ ] Run Lighthouse on mobile & desktop (targets: SEO ≥ 90, Accessibility ≥ 90, Best Practices ≥ 90).
