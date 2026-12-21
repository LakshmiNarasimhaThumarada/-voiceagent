# Database Schema & ER Diagram — Voice-Controlled AI Jobs Portal

> **Database:** PostgreSQL 16+  
> **ORM & Migrations:** SQLAlchemy 2.x (async) + Alembic  
> **Extensions:** `pgcrypto` (or `uuid-ossp`), `pg_trgm` (fuzzy typo-tolerant search)

---

## 1. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o| SEEKER_PROFILES : "has"
    USERS ||--o{ SAVED_JOBS : "saves"
    USERS ||--o{ APPLICATION_EVENTS : "tracks"
    USERS ||--o{ VOICE_SESSIONS : "owns (optional)"
    USERS ||--o{ JOBS : "creates / reviews"
    USERS ||--o{ ARTICLES : "authors"
    USERS ||--o{ EXAM_GUIDES : "authors"
    USERS ||--o{ PENDING_CONFIRMATIONS : "requests"
    USERS ||--o{ AUDIT_LOGS : "triggers"

    CATEGORIES ||--o{ JOBS : "classifies"
    JOBS ||--o{ SAVED_JOBS : "bookmarked_in"
    JOBS ||--o{ APPLICATION_EVENTS : "applied_via"

    VOICE_SESSIONS ||--o{ VOICE_MESSAGES : "contains"
    VOICE_SESSIONS ||--o{ PENDING_CONFIRMATIONS : "created_in"
    VOICE_SESSIONS ||--o{ GENERATED_REPORTS : "requested_in"

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        string role "guest | seeker | admin"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    SEEKER_PROFILES {
        uuid user_id PK,FK
        string education_level
        numeric experience_years
        string[] skills
        string preferred_location
        string preferred_work_mode "onsite | remote | hybrid | any"
        numeric min_salary_lpa
        boolean wants_government
        timestamptz updated_at
    }

    CATEGORIES {
        uuid id PK
        string slug UK
        string name
        string description
        int display_order
        boolean is_active
    }

    JOBS {
        uuid id PK
        string slug UK
        uuid category_id FK
        string title
        string company_name
        string sector "government | private"
        string work_mode "onsite | remote | hybrid"
        string employment_type "full_time | part_time | contract | internship | apprenticeship"
        string location_city
        string location_state
        string location_country
        numeric salary_min_lpa "nullable"
        numeric salary_max_lpa "nullable"
        string salary_display "verified text or NULL"
        numeric exp_min_years
        numeric exp_max_years "nullable"
        string[] qualification_tags
        text eligibility_summary
        text description_md
        text how_to_apply_md
        string official_notification_url
        string apply_url
        date posted_date
        date closing_date "nullable"
        string status "draft | pending | published | rejected | expired"
        tsvector search_tsv
        uuid created_by FK
        uuid approved_by FK
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }

    SAVED_JOBS {
        uuid user_id PK,FK
        uuid job_id PK,FK
        timestamptz saved_at
    }

    APPLICATION_EVENTS {
        uuid id PK
        uuid user_id FK "nullable"
        uuid job_id FK
        string event_type "viewed | apply_clicked | official_notification_clicked"
        timestamptz created_at
    }

    ARTICLES {
        uuid id PK
        string slug UK
        string title
        string topic "interview | resume | roadmap | fresher_advice | career"
        text excerpt
        text content_md
        string meta_description
        string status "draft | pending | published | archived"
        uuid author_id FK
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }

    EXAM_GUIDES {
        uuid id PK
        string slug UK
        string title
        string conducting_body
        string eligibility_text
        date notification_date
        date exam_date "nullable"
        date closing_date "nullable"
        string official_url
        text content_md
        string status "draft | pending | published | expired"
        uuid author_id FK
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
    }

    VOICE_SESSIONS {
        uuid id PK
        uuid user_id FK "nullable for guest"
        string role_snapshot "guest | seeker | admin"
        int current_generation_id
        jsonb ui_state_snapshot
        string status "active | closed | expired"
        timestamptz created_at
        timestamptz last_active_at
    }

    VOICE_MESSAGES {
        uuid id PK
        uuid session_id FK
        uuid turn_id
        string speaker "user | assistant | tool"
        text content
        jsonb tool_meta
        int generation_id
        timestamptz created_at
    }

    PENDING_CONFIRMATIONS {
        uuid id PK
        uuid session_id FK
        uuid requested_by FK
        string action_type "create_job | update_job | publish_job | delete_job | create_article"
        string target_entity_type
        uuid target_entity_id "nullable"
        jsonb before_snapshot
        jsonb after_payload
        text summary_text
        string status "pending | approved | rejected | expired | executed | failed"
        timestamptz expires_at
        timestamptz resolved_at
        timestamptz created_at
    }

    GENERATED_REPORTS {
        uuid id PK
        uuid requested_by FK
        uuid session_id FK "nullable"
        string report_type "weekly_jobs | traffic_summary | expiring_jobs"
        date period_start
        date period_end
        jsonb payload
        timestamptz created_at
    }

    ANALYTICS_DAILY {
        date day PK
        string metric_key PK
        string dimension PK
        bigint value
        timestamptz updated_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK "nullable"
        string actor_role
        string action
        string entity_type
        uuid entity_id "nullable"
        string source "rest | voice_confirmed"
        jsonb diff_json
        timestamptz created_at
    }
```

---

## 2. Why These Normalized Columns Matter for Voice Queries

| Example Voice Command | Indexed SQL Predicate |
| :--- | :--- |
| *"Find Java developer jobs for freshers"* | `search_tsv @@ plainto_tsquery('english', 'java developer') AND exp_min_years = 0 AND status = 'published'` |
| *"Show me remote jobs in Hyderabad"* | `work_mode = 'remote' AND LOWER(location_city) = 'hyderabad'` *(or remote OR city, clarified by tool arg)* |
| *"Filter jobs with salaries above 5 LPA"* | `salary_max_lpa >= 5.0` *(excludes jobs with unknown salary rather than inventing values)* |
| *"Show me government jobs closing this week"* | `sector = 'government' AND closing_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7` |
| *"Show all pending job posts"* *(Admin)* | `status = 'pending'` |
| *"Find jobs expiring tomorrow"* *(Admin)* | `status = 'published' AND closing_date = CURRENT_DATE + 1` |

---

## 3. Essential Indexes

- `jobs`:
  - `UNIQUE (slug)`
  - `GIN (search_tsv)` (weighted: `title` A, `company_name` B, `location_city` B, `qualification_tags` B, `eligibility_summary`/`description_md` C)
  - `GIN (title gin_trgm_ops)` (handles voice-transcription typos like *"devloper"*)
  - `GIN (qualification_tags)`
  - Composite B-tree: `(status, sector, closing_date)`, `(status, category_id, published_at DESC)`, `(status, work_mode, location_city)`, `(status, salary_max_lpa)`
- `voice_messages`: `(session_id, created_at)`
- `pending_confirmations`: `(requested_by, status, expires_at)`
- `application_events`: `(job_id, event_type, created_at)` and `(user_id, created_at DESC)`
- `articles` / `exam_guides`: `UNIQUE (slug)`, `(status, published_at DESC)`
- `audit_logs`: `(created_at DESC)`, `(entity_type, entity_id)`

---

## 4. LangGraph Checkpointing

LangGraph stores conversational graph state via `AsyncPostgresSaver` in dedicated checkpoint tables (`checkpoints`, `checkpoint_blobs`, `checkpoint_writes`) in the same PostgreSQL database (isolated schema `langgraph` recommended), keyed by `thread_id = str(voice_session.id)`.

---

## 5. Seed Categories

Aligned with the 19-page portal blueprint:
1. `government` — Government Jobs
2. `private` — Private Jobs
3. `it-software` — IT & Software
4. `banking` — Banking
5. `healthcare` — Healthcare
6. `engineering` — Engineering
7. `internships` — Internships
8. `education` — Education *(added only once populated with active listings — no thin/empty category pages)*
