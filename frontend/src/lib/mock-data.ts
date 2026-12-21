import type {
  AuditLogEntry,
  CareerArticle,
  CategoryInfo,
  ExamGuide,
  JobListing,
  PendingConfirmationPreview,
} from "@/types/portal";

export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "VoicePilot AI Jobs Portal";

export const CATEGORIES: CategoryInfo[] = [
  {
    slug: "government",
    name: "Government Jobs",
    shortName: "Government",
    description: "Central, state, PSU, and judicial recruitment notifications with official links.",
    href: "/jobs/government",
    sectorFilter: "government",
  },
  {
    slug: "private",
    name: "Private Jobs",
    shortName: "Private",
    description: "Verified corporate openings across product companies, services, and startups.",
    href: "/jobs/private",
    sectorFilter: "private",
  },
  {
    slug: "it-software",
    name: "IT & Software",
    shortName: "IT & Software",
    description: "Software engineering, backend, cloud, QA, and data roles for freshers and experienced pros.",
    href: "/jobs/it-software",
  },
  {
    slug: "banking",
    name: "Banking Jobs",
    shortName: "Banking",
    description: "Probationary officer, clerk, analyst, and financial services opportunities.",
    href: "/jobs/banking",
  },
  {
    slug: "healthcare",
    name: "Healthcare Jobs",
    shortName: "Healthcare",
    description: "Hospital operations, nursing, clinical research, and medical support openings.",
    href: "/jobs/healthcare",
  },
  {
    slug: "engineering",
    name: "Engineering Jobs",
    shortName: "Engineering",
    description: "Mechanical, civil, electrical, project engineering, and manufacturing roles.",
    href: "/jobs/engineering",
  },
  {
    slug: "internships",
    name: "Internships",
    shortName: "Internships",
    description: "Paid internships, graduate traineeships, and apprenticeship programs for students.",
    href: "/jobs/internships",
  },
];

function relativeIsoDate(offsetDays: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

/**
 * Phase 2 UI fixture data matching the Phase 0 normalized PostgreSQL schema.
 * Replaced by live FastAPI + PostgreSQL queries in Phase 3.
 */
export const MOCK_JOBS: JobListing[] = [
  {
    id: "job-001",
    slug: "junior-java-developer-fresher-hyderabad",
    title: "Junior Java Developer (Freshers)",
    companyName: "Deccan Cloud Systems",
    categorySlug: "it-software",
    categoryName: "IT & Software",
    sector: "private",
    workMode: "remote",
    employmentType: "full_time",
    locationCity: "Hyderabad",
    locationState: "Telangana",
    locationCountry: "India",
    salaryMinLpa: 5.5,
    salaryMaxLpa: 7.5,
    salaryDisplay: "₹5.5 – 7.5 LPA",
    expMinYears: 0,
    expMaxYears: 1,
    qualificationTags: ["B.Tech", "MCA", "B.Sc CS", "Java", "Spring Boot"],
    eligibilitySummary:
      "2024–2026 graduates in CS/IT or related fields with strong core Java, SQL, and REST API fundamentals.",
    descriptionParagraphs: [
      "Join the backend platform engineering team building reliable APIs and microservices used by enterprise HR and recruitment workflows.",
      "Freshers receive structured 6-week onboarding, pair programming with senior mentors, and clear technical progression paths.",
    ],
    responsibilities: [
      "Develop and maintain REST endpoints using Java 21 and Spring Boot.",
      "Write unit and integration tests using JUnit and PostgreSQL test containers.",
      "Collaborate with frontend engineers on typed OpenAPI contracts.",
      "Participate in code reviews and sprint planning ceremonies.",
    ],
    howToApplySteps: [
      "Review the eligibility criteria and ensure your GitHub or project portfolio is updated.",
      "Click the official careers portal link below.",
      "Submit your resume with Java/Spring Boot coursework or internship projects.",
    ],
    officialNotificationUrl: "https://example.org/careers/deccan-cloud-java-fresher",
    applyUrl: "https://example.org/careers/deccan-cloud-java-fresher/apply",
    postedDate: relativeIsoDate(-2),
    closingDate: relativeIsoDate(12),
    status: "published",
  },
  {
    id: "job-002",
    slug: "python-backend-engineer-remote-india",
    title: "Python Backend Engineer (FastAPI)",
    companyName: "Vayu Data Labs",
    categorySlug: "it-software",
    categoryName: "IT & Software",
    sector: "private",
    workMode: "remote",
    employmentType: "full_time",
    locationCity: "Bengaluru",
    locationState: "Karnataka",
    locationCountry: "India",
    salaryMinLpa: 9,
    salaryMaxLpa: 14,
    salaryDisplay: "₹9 – 14 LPA",
    expMinYears: 1,
    expMaxYears: 3,
    qualificationTags: ["B.Tech", "Any Graduate", "Python", "FastAPI", "PostgreSQL"],
    eligibilitySummary:
      "1–3 years of production Python backend experience with async APIs, relational schemas, and Redis caching.",
    descriptionParagraphs: [
      "Vayu Data Labs builds real-time workflow orchestration products for distributed operations teams.",
      "This role is 100% remote within India with flexible core overlap hours and annual learning stipend.",
    ],
    responsibilities: [
      "Design low-latency FastAPI services backed by PostgreSQL and SQLAlchemy.",
      "Implement Redis Streams workers and safe retry/idempotency logic.",
      "Monitor p95 latency and reliability with OpenTelemetry.",
    ],
    howToApplySteps: [
      "Prepare a concise 1–2 page resume highlighting backend APIs you shipped.",
      "Use the official apply link and complete the short technical screening form.",
    ],
    officialNotificationUrl: "https://example.org/careers/vayu-python-fastapi",
    applyUrl: "https://example.org/careers/vayu-python-fastapi/apply",
    postedDate: relativeIsoDate(-1),
    closingDate: relativeIsoDate(18),
    status: "published",
  },
  {
    id: "job-003",
    slug: "assistant-administrative-officer-state-board-2026",
    title: "Assistant Administrative Officer (Recruitment 2026)",
    companyName: "State Public Services Board",
    categorySlug: "banking",
    categoryName: "Government Jobs",
    sector: "government",
    workMode: "onsite",
    employmentType: "full_time",
    locationCity: "Visakhapatnam",
    locationState: "Andhra Pradesh",
    locationCountry: "India",
    salaryMinLpa: 6.2,
    salaryMaxLpa: 8.8,
    salaryDisplay: "Level 7 Pay Matrix (approx. ₹6.2 – 8.8 LPA)",
    expMinYears: 0,
    expMaxYears: 1,
    qualificationTags: ["Any Graduate", "Government Exam", "Typing"],
    eligibilitySummary:
      "Recognized bachelor's degree with minimum 55% aggregate. Age limit 21–30 years (relaxations per official notification).",
    descriptionParagraphs: [
      "Official direct recruitment notification for Assistant Administrative Officer vacancies across regional district offices.",
      "Selection comprises a Computer-Based Test (CBT), document verification, and regional language proficiency check.",
    ],
    responsibilities: [
      "Coordinate citizen service records and compliance documentation.",
      "Assist senior officers with budget tracking and scheduled reporting.",
      "Maintain digital records in state e-governance portals.",
    ],
    howToApplySteps: [
      "Download and read the complete official PDF notification carefully.",
      "Complete one-time registration on the official recruitment portal before the closing date.",
      "Upload scanned photo, signature, and degree certificate and pay the applicable fee.",
    ],
    officialNotificationUrl: "https://example.org/notifications/spsb-aao-2026.pdf",
    applyUrl: "https://example.org/notifications/spsb-aao-2026/apply",
    postedDate: relativeIsoDate(-5),
    closingDate: relativeIsoDate(4),
    status: "published",
  },
  {
    id: "job-004",
    slug: "probationary-officer-digital-banking-2026",
    title: "Probationary Officer — Digital Banking Track",
    companyName: "National Cooperative Bank",
    categorySlug: "banking",
    categoryName: "Banking",
    sector: "government",
    workMode: "onsite",
    employmentType: "full_time",
    locationCity: "Hyderabad",
    locationState: "Telangana",
    locationCountry: "India",
    salaryMinLpa: 7.4,
    salaryMaxLpa: 10.2,
    salaryDisplay: "₹7.4 – 10.2 LPA (CTC incl. allowances)",
    expMinYears: 0,
    expMaxYears: 1,
    qualificationTags: ["Any Graduate", "B.Com", "MBA", "Finance"],
    eligibilitySummary:
      "Graduates in any discipline from a recognized university. Familiarity with digital payments and UPI ecosystems is a plus.",
    descriptionParagraphs: [
      "Scale digital onboarding, retail lending, and branch operations under a structured 12-month probationary training program.",
    ],
    responsibilities: [
      "Support branch credit appraisal and KYC compliance workflows.",
      "Guide customers through digital banking and mobile security features.",
      "Prepare daily reconciliation and branch performance reports.",
    ],
    howToApplySteps: [
      "Verify age and educational eligibility in the official notification.",
      "Submit your online exam application prior to the deadline.",
    ],
    officialNotificationUrl: "https://example.org/banking/ncb-po-2026",
    applyUrl: "https://example.org/banking/ncb-po-2026/apply",
    postedDate: relativeIsoDate(-3),
    closingDate: relativeIsoDate(1),
    status: "published",
  },
  {
    id: "job-005",
    slug: "junior-electrical-project-engineer-chennai",
    title: "Junior Electrical Project Engineer",
    companyName: "Coromandel Power & Infra",
    categorySlug: "engineering",
    categoryName: "Engineering",
    sector: "private",
    workMode: "onsite",
    employmentType: "full_time",
    locationCity: "Chennai",
    locationState: "Tamil Nadu",
    locationCountry: "India",
    salaryMinLpa: 4.5,
    salaryMaxLpa: 6.5,
    salaryDisplay: "₹4.5 – 6.5 LPA",
    expMinYears: 0,
    expMaxYears: 2,
    qualificationTags: ["B.E. Electrical", "B.Tech EEE", "AutoCAD"],
    eligibilitySummary:
      "B.E./B.Tech in Electrical/EEE with basic AutoCAD and substation safety fundamentals.",
    descriptionParagraphs: [
      "Work alongside site project managers on industrial power distribution, QA inspections, and commissioning timelines.",
    ],
    responsibilities: [
      "Assist with load calculations, single-line diagrams, and BOQ verification.",
      "Track vendor deliveries and daily installation progress reports.",
      "Ensure electrical safety compliance across project sites.",
    ],
    howToApplySteps: [
      "Keep your academic transcripts and AutoCAD sample ready.",
      "Apply directly via the company careers page.",
    ],
    officialNotificationUrl: "https://example.org/careers/coromandel-eee",
    applyUrl: "https://example.org/careers/coromandel-eee/apply",
    postedDate: relativeIsoDate(-4),
    closingDate: relativeIsoDate(15),
    status: "published",
  },
  {
    id: "job-006",
    slug: "clinical-data-associate-hyderabad-hybrid",
    title: "Clinical Data Associate",
    companyName: "Sahyadri Life Sciences",
    categorySlug: "healthcare",
    categoryName: "Healthcare",
    sector: "private",
    workMode: "hybrid",
    employmentType: "full_time",
    locationCity: "Hyderabad",
    locationState: "Telangana",
    locationCountry: "India",
    salaryMinLpa: 4.2,
    salaryMaxLpa: 5.8,
    salaryDisplay: "₹4.2 – 5.8 LPA",
    expMinYears: 0,
    expMaxYears: 2,
    qualificationTags: ["B.Pharm", "M.Sc Life Sciences", "GCP", "Excel"],
    eligibilitySummary:
      "B.Pharm, Pharm.D, or Life Sciences graduate with strong attention to detail and spreadsheet validation skills.",
    descriptionParagraphs: [
      "Support clinical trial data cleaning, query management, and regulatory readiness for global pharmaceutical studies.",
    ],
    responsibilities: [
      "Review electronic case report forms (eCRF) for accuracy and completeness.",
      "Raise and track data clarification queries with study coordinators.",
      "Follow ICH-GCP documentation standards on all active trials.",
    ],
    howToApplySteps: [
      "Update your resume with any clinical research coursework or internships.",
      "Submit your application through the official careers portal.",
    ],
    officialNotificationUrl: "https://example.org/careers/sahyadri-clinical-data",
    applyUrl: "https://example.org/careers/sahyadri-clinical-data/apply",
    postedDate: relativeIsoDate(-2),
    closingDate: relativeIsoDate(20),
    status: "published",
  },
  {
    id: "job-007",
    slug: "frontend-react-internship-remote-paid",
    title: "Frontend Engineering Intern (React & TypeScript)",
    companyName: "Narmada Digital Studio",
    categorySlug: "internships",
    categoryName: "Internships",
    sector: "private",
    workMode: "remote",
    employmentType: "internship",
    locationCity: "Hyderabad",
    locationState: "Telangana",
    locationCountry: "India",
    salaryMinLpa: 2.4,
    salaryMaxLpa: 3.6,
    salaryDisplay: "₹20,000 – ₹30,000 / month stipend",
    expMinYears: 0,
    expMaxYears: 0,
    qualificationTags: ["Students", "B.Tech", "React", "TypeScript", "Tailwind"],
    eligibilitySummary:
      "Final-year students or recent graduates comfortable with React, TypeScript, and responsive CSS.",
    descriptionParagraphs: [
      "Six-month paid internship working on accessible web interfaces, design systems, and voice-first user journeys with potential PPO conversion.",
    ],
    responsibilities: [
      "Build reusable accessible React/Next.js components.",
      "Write clean TypeScript props and respond to design review feedback.",
      "Collaborate asynchronously with product and backend mentors.",
    ],
    howToApplySteps: [
      "Include links to 2 live demos or GitHub repositories.",
      "Complete the short application on the official page.",
    ],
    officialNotificationUrl: "https://example.org/internships/narmada-react",
    applyUrl: "https://example.org/internships/narmada-react/apply",
    postedDate: relativeIsoDate(-1),
    closingDate: relativeIsoDate(9),
    status: "published",
  },
  {
    id: "job-008",
    slug: "staff-nurse-district-hospital-contract-2026",
    title: "Staff Nurse — Regional Medical Hospital",
    companyName: "Regional Health Services Directorate",
    categorySlug: "healthcare",
    categoryName: "Healthcare",
    sector: "government",
    workMode: "onsite",
    employmentType: "contract",
    locationCity: "Vijayawada",
    locationState: "Andhra Pradesh",
    locationCountry: "India",
    salaryMinLpa: null,
    salaryMaxLpa: null,
    salaryDisplay: null, // Intentionally null to demonstrate honest "Not disclosed" UI
    expMinYears: 0,
    expMaxYears: 2,
    qualificationTags: ["B.Sc Nursing", "GNM", "Registered Nurse"],
    eligibilitySummary:
      "Valid State Nursing Council registration with B.Sc Nursing or GNM diploma. Exact consolidated pay per official annexure.",
    descriptionParagraphs: [
      "Contractual recruitment notification for Staff Nurses supporting outpatient and emergency care units.",
    ],
    responsibilities: [
      "Deliver patient care aligned with hospital safety and hygiene protocols.",
      "Maintain accurate shift handoff charts and medication schedules.",
    ],
    howToApplySteps: [
      "Verify registration certificate validity before applying.",
      "Review the official notification for annexure fee and document checklist.",
    ],
    officialNotificationUrl: "https://example.org/health/rhsd-staff-nurse-2026",
    applyUrl: "https://example.org/health/rhsd-staff-nurse-2026/apply",
    postedDate: relativeIsoDate(-3),
    closingDate: relativeIsoDate(5),
    status: "published",
  },
  {
    id: "job-009",
    slug: "graduate-mechanical-engineer-trainee-pune",
    title: "Graduate Engineer Trainee — Mechanical & CAD",
    companyName: "Sahyadri Precision Manufacturing",
    categorySlug: "engineering",
    categoryName: "Engineering",
    sector: "private",
    workMode: "hybrid",
    employmentType: "apprenticeship",
    locationCity: "Pune",
    locationState: "Maharashtra",
    locationCountry: "India",
    salaryMinLpa: 5.1,
    salaryMaxLpa: 6.0,
    salaryDisplay: "₹5.1 – 6.0 LPA",
    expMinYears: 0,
    expMaxYears: 1,
    qualificationTags: ["B.E. Mechanical", "SolidWorks", "Quality Assurance"],
    eligibilitySummary:
      "2025/2026 Mechanical Engineering graduates with academic project exposure to CAD modeling or lean manufacturing.",
    descriptionParagraphs: [
      "Rotational 12-month engineering program covering CAD design review, quality assurance, and production optimization.",
    ],
    responsibilities: [
      "Support tolerance checks and 3D fixture modeling.",
      "Document root-cause analysis notes on pilot production runs.",
    ],
    howToApplySteps: [
      "Prepare your CAD portfolio summary and apply on the official portal.",
    ],
    officialNotificationUrl: "https://example.org/careers/sahyadri-precision-get",
    applyUrl: "https://example.org/careers/sahyadri-precision-get/apply",
    postedDate: relativeIsoDate(-6),
    closingDate: relativeIsoDate(21),
    status: "published",
  },
  // Pending sample used in Admin Dashboard preview only (not shown publicly)
  {
    id: "job-pending-01",
    slug: "qa-automation-engineer-playwright-pending",
    title: "QA Automation Engineer (Playwright)",
    companyName: "Kaveri Fintech",
    categorySlug: "it-software",
    categoryName: "IT & Software",
    sector: "private",
    workMode: "hybrid",
    employmentType: "full_time",
    locationCity: "Hyderabad",
    locationState: "Telangana",
    locationCountry: "India",
    salaryMinLpa: 7.0,
    salaryMaxLpa: 10.5,
    salaryDisplay: "₹7.0 – 10.5 LPA",
    expMinYears: 1,
    expMaxYears: 3,
    qualificationTags: ["B.Tech", "Playwright", "TypeScript", "API Testing"],
    eligibilitySummary: "Pending editorial verification of official notification link.",
    descriptionParagraphs: ["Draft listing awaiting admin review before publishing."],
    responsibilities: ["Automate critical checkout and onboarding flows with Playwright."],
    howToApplySteps: ["Submit via official portal once verified."],
    officialNotificationUrl: "https://example.org/careers/kaveri-qa",
    applyUrl: "https://example.org/careers/kaveri-qa/apply",
    postedDate: relativeIsoDate(0),
    closingDate: relativeIsoDate(14),
    status: "pending",
  },
];

export const PUBLISHED_JOBS: JobListing[] = MOCK_JOBS.filter(
  (job) => job.status === "published"
);

export const PENDING_JOBS: JobListing[] = MOCK_JOBS.filter(
  (job) => job.status === "pending"
);

export const MOCK_ARTICLES: CareerArticle[] = [
  {
    id: "art-001",
    slug: "fresher-java-backend-interview-roadmap-2026",
    title: "A Practical Java Backend Interview Roadmap for Freshers (2026)",
    topic: "roadmap",
    topicLabel: "Skill Roadmap",
    excerpt:
      "Focus on the exact fundamentals hiring managers test: core Java collections, SQL joins, REST API design, and one deployed project you can defend clearly.",
    readTimeMinutes: 7,
    publishedDate: relativeIsoDate(-4),
    authorName: "Editorial Career Team",
    sections: [
      {
        heading: "1. Master Core Java Before Frameworks",
        body: [
          "Most fresher rejections happen on basics, not exotic tools. Be fluent in OOP principles, equals/hashCode contracts, HashMap internals, checked vs. unchecked exceptions, and Java Streams.",
          "Practice explaining why you chose a List over a Set or how immutability prevents subtle bugs in concurrent code.",
        ],
      },
      {
        heading: "2. Write Clean SQL Without Guessing",
        body: [
          "Every backend interview expects solid relational thinking: INNER vs. LEFT JOIN, GROUP BY/HAVING, indexing basics, and N+1 query pitfalls.",
          "Build a small job-search API in PostgreSQL and practice inspecting query plans with EXPLAIN ANALYZE.",
        ],
      },
      {
        heading: "3. Ship One Honest, Complete Project",
        body: [
          "A single well-tested Spring Boot service with authentication, pagination, input validation, and a clear README beats five unfinished tutorial clones.",
        ],
      },
    ],
    keyTakeaways: [
      "Prioritize Java fundamentals, SQL, and HTTP/REST semantics over memorizing buzzwords.",
      "Document trade-offs and database schema decisions inside your project README.",
      "Practice speaking through your debugging steps out loud before technical rounds.",
    ],
  },
  {
    id: "art-002",
    slug: "how-to-read-government-job-notifications-without-missing-clauses",
    title: "How to Read Government Job Notifications Without Missing Critical Clauses",
    topic: "fresher_advice",
    topicLabel: "Fresher Guide",
    excerpt:
      "A 5-minute checklist for verifying age cutoffs, reservation certificates, exact closing timestamps, and official domains before paying an application fee.",
    readTimeMinutes: 5,
    publishedDate: relativeIsoDate(-7),
    authorName: "Editorial Career Team",
    sections: [
      {
        heading: "Verify the Official Domain First",
        body: [
          "Always cross-check recruitment PDFs directly on the conducting body's official portal before uploading documents or paying fees.",
        ],
      },
      {
        heading: "Check Cut-off Dates, Not Just Years",
        body: [
          "Eligibility for age and final-year results is always measured against a specific reference date printed in the PDF—never assume it means the exam date.",
        ],
      },
    ],
    keyTakeaways: [
      "Keep scanned photo/signature specs matching exact KB and pixel limits.",
      "Save the final submitted PDF acknowledgment and fee receipt immediately.",
    ],
  },
  {
    id: "art-003",
    slug: "resume-checklist-that-passes-both-ats-and-human-review",
    title: "A One-Page Resume Checklist for Both ATS and Human Reviewers",
    topic: "resume",
    topicLabel: "Resume Guide",
    excerpt:
      "Replace vague duty lists with measurable outcomes, clean typography, and skill keywords grounded in projects you actually built.",
    readTimeMinutes: 6,
    publishedDate: relativeIsoDate(-10),
    authorName: "Editorial Career Team",
    sections: [
      {
        heading: "Keep Layout Boring and Scannable",
        body: [
          "Use single-column headings, consistent spacing, and selectable PDF text. Avoid heavy graphics or multi-column tables that scramble ATS extraction.",
        ],
      },
      {
        heading: "Write Action + Tool + Impact Bullets",
        body: [
          "Instead of 'Worked on backend APIs', write 'Built paginated FastAPI search endpoints in PostgreSQL reducing filter latency from 480ms to 95ms'.",
        ],
      },
    ],
    keyTakeaways: [
      "Limit freshers and early-career resumes to one clean page.",
      "Tailor your top 3 skills to match verified requirements from the job description.",
    ],
  },
];

export const MOCK_EXAMS: ExamGuide[] = [
  {
    id: "exam-001",
    slug: "state-public-services-aao-exam-guide-2026",
    title: "State Public Services Board — AAO Recruitment Exam 2026",
    conductingBody: "State Public Services Board",
    category: "Administrative / State Govt",
    eligibilityText: "Recognized Bachelor's degree (55%+), age 21–30 years",
    notificationDate: relativeIsoDate(-5),
    examDate: relativeIsoDate(45),
    closingDate: relativeIsoDate(4),
    status: "active",
    officialUrl: "https://example.org/notifications/spsb-aao-2026.pdf",
    summary:
      "Structured breakdown of the CBT pattern, negative marking rules, document verification checklist, and realistic 6-week revision plan.",
    highlights: [
      "Stage 1: Objective CBT covering Quantitative Aptitude, Reasoning, English, and General Awareness.",
      "Stage 2: Document verification and regional language proficiency check.",
      "Negative marking: 0.25 per incorrect response (confirm latest addendum on official portal).",
    ],
    prepSteps: [
      "Weeks 1–2: Complete syllabus mapping and revise core arithmetic/DI formulas.",
      "Weeks 3–4: Solve timed sectional mocks focusing on accuracy before speed.",
      "Weeks 5–6: Take full-length CBT mocks and review current affairs notes daily.",
    ],
  },
  {
    id: "exam-002",
    slug: "national-cooperative-bank-po-exam-guide-2026",
    title: "National Cooperative Bank — PO Preliminary & Mains Guide",
    conductingBody: "National Cooperative Bank",
    category: "Banking Exams",
    eligibilityText: "Graduate in any discipline from a recognized university",
    notificationDate: relativeIsoDate(-3),
    examDate: relativeIsoDate(60),
    closingDate: relativeIsoDate(1),
    status: "active",
    officialUrl: "https://example.org/banking/ncb-po-2026",
    summary:
      "Understand Prelims vs. Mains weightage, sectional timing constraints, banking awareness topics, and interview readiness.",
    highlights: [
      "Prelims qualifies candidates for Mains; final merit combines Mains + Interview.",
      "Digital banking, RBI policy basics, and financial literacy carry high weightage.",
    ],
    prepSteps: [
      "Practice puzzles and seating arrangements under strict 20-minute timers.",
      "Read concise monthly banking and economy summaries.",
      "Prepare clear explanations of your academic background for the interview panel.",
    ],
  },
];

export const MOCK_PENDING_CONFIRMATIONS: PendingConfirmationPreview[] = [
  {
    id: "conf-901",
    actionType: "update_deadline",
    summary: "Extend application deadline for Junior Java Developer (Freshers)",
    beforeValue: `closing_date: ${relativeIsoDate(12)}`,
    afterValue: `closing_date: ${relativeIsoDate(22)}`,
    requestedAt: "Today, 09:32 AM",
    expiresInMinutes: 8,
  },
];

export const MOCK_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: "aud-1",
    actor: "admin@voicepilot.local",
    source: "rest",
    action: "job.published",
    target: "Junior Java Developer (Freshers)",
    timestamp: "2 hours ago",
  },
  {
    id: "aud-2",
    actor: "admin@voicepilot.local",
    source: "voice_confirmed",
    action: "job.deadline_updated",
    target: "Probationary Officer — Digital Banking Track",
    timestamp: "Yesterday, 05:18 PM",
  },
  {
    id: "aud-3",
    actor: "admin@voicepilot.local",
    source: "rest",
    action: "article.published",
    target: "A Practical Java Backend Interview Roadmap for Freshers (2026)",
    timestamp: "4 days ago",
  },
];

export function filterMockJobs(
  jobs: JobListing[],
  filters: {
    q?: string;
    sector?: string;
    category?: string;
    workMode?: string;
    location?: string;
    salaryMinLpa?: number | null;
    freshersOnly?: boolean;
    closingWithinDays?: number | null;
    sort?: string;
  }
): JobListing[] {
  const q = (filters.q ?? "").trim().toLowerCase();
  const location = (filters.location ?? "").trim().toLowerCase();

  const results = jobs.filter((job) => {
    if (filters.sector && filters.sector !== "all" && job.sector !== filters.sector) {
      return false;
    }
    if (filters.category && filters.category !== "all") {
      if (filters.category === "government") {
        if (job.sector !== "government") return false;
      } else if (filters.category === "private") {
        if (job.sector !== "private") return false;
      } else if (job.categorySlug !== filters.category) {
        return false;
      }
    }
    if (filters.workMode && filters.workMode !== "all" && job.workMode !== filters.workMode) {
      return false;
    }
    if (location) {
      const hay = `${job.locationCity} ${job.locationState} ${job.locationCountry}`.toLowerCase();
      if (!hay.includes(location)) return false;
    }
    if (filters.salaryMinLpa && filters.salaryMinLpa > 0) {
      if (job.salaryMaxLpa === null || job.salaryMaxLpa < filters.salaryMinLpa) {
        return false;
      }
    }
    if (filters.freshersOnly && job.expMinYears > 0) {
      return false;
    }
    if (filters.closingWithinDays && filters.closingWithinDays > 0) {
      if (!job.closingDate) return false;
      const now = new Date();
      const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const diff = Math.ceil(
        (new Date(`${job.closingDate}T00:00:00Z`).getTime() - todayUtc) /
          (1000 * 60 * 60 * 24)
      );
      if (diff < 0 || diff > filters.closingWithinDays) return false;
    }
    if (q) {
      const haystack = [
        job.title,
        job.companyName,
        job.categoryName,
        job.locationCity,
        job.locationState,
        job.eligibilitySummary,
        ...job.qualificationTags,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...results];
  if (filters.sort === "closing_soon") {
    sorted.sort((a, b) => {
      if (!a.closingDate) return 1;
      if (!b.closingDate) return -1;
      return a.closingDate.localeCompare(b.closingDate);
    });
  } else if (filters.sort === "salary_desc") {
    sorted.sort((a, b) => (b.salaryMaxLpa ?? -1) - (a.salaryMaxLpa ?? -1));
  } else {
    sorted.sort((a, b) => b.postedDate.localeCompare(a.postedDate));
  }

  return sorted;
}
