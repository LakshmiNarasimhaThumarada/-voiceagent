export type JobSector = "government" | "private";
export type WorkMode = "onsite" | "remote" | "hybrid";
export type EmploymentType =
  | "full_time"
  | "part_time"
  | "contract"
  | "internship"
  | "apprenticeship";

export type CategorySlug =
  | "government"
  | "private"
  | "it-software"
  | "banking"
  | "healthcare"
  | "engineering"
  | "internships";

export type JobStatus = "draft" | "pending" | "published" | "rejected" | "expired";

export interface CategoryInfo {
  slug: CategorySlug;
  name: string;
  shortName: string;
  description: string;
  href: string;
  sectorFilter?: JobSector;
}

export interface JobListing {
  id: string;
  slug: string;
  title: string;
  companyName: string;
  categorySlug: Exclude<CategorySlug, "government" | "private">;
  categoryName: string;
  sector: JobSector;
  workMode: WorkMode;
  employmentType: EmploymentType;
  locationCity: string;
  locationState: string;
  locationCountry: string;
  salaryMinLpa: number | null;
  salaryMaxLpa: number | null;
  salaryDisplay: string | null;
  expMinYears: number;
  expMaxYears: number | null;
  qualificationTags: string[];
  eligibilitySummary: string;
  descriptionParagraphs: string[];
  responsibilities: string[];
  howToApplySteps: string[];
  officialNotificationUrl: string;
  applyUrl: string;
  postedDate: string; // ISO YYYY-MM-DD
  closingDate: string | null; // ISO YYYY-MM-DD
  status: JobStatus;
}

export interface JobFilters {
  q?: string;
  sector?: JobSector | "all";
  category?: CategorySlug | "all";
  workMode?: WorkMode | "all";
  location?: string;
  salaryMinLpa?: number | null;
  freshersOnly?: boolean;
  closingWithinDays?: number | null;
  sort?: "latest" | "closing_soon" | "salary_desc";
}

export type ArticleTopic =
  | "interview"
  | "resume"
  | "roadmap"
  | "fresher_advice"
  | "career";

export interface CareerArticle {
  id: string;
  slug: string;
  title: string;
  topic: ArticleTopic;
  topicLabel: string;
  excerpt: string;
  readTimeMinutes: number;
  publishedDate: string;
  authorName: string;
  sections: { heading: string; body: string[] }[];
  keyTakeaways: string[];
}

export interface ExamGuide {
  id: string;
  slug: string;
  title: string;
  conductingBody: string;
  category: string;
  eligibilityText: string;
  notificationDate: string;
  examDate: string | null;
  closingDate: string | null;
  status: "active" | "upcoming";
  officialUrl: string;
  summary: string;
  highlights: string[];
  prepSteps: string[];
}

export interface PendingConfirmationPreview {
  id: string;
  actionType: "create_job" | "update_deadline" | "publish_job" | "delete_job";
  summary: string;
  beforeValue: string;
  afterValue: string;
  requestedAt: string;
  expiresInMinutes: number;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  source: "rest" | "voice_confirmed";
  action: string;
  target: string;
  timestamp: string;
}
