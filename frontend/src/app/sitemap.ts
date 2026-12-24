import type { MetadataRoute } from "next";
import { MOCK_ARTICLES, MOCK_EXAMS, PUBLISHED_JOBS } from "@/lib/mock-data";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const INTERNAL_API =
  process.env.INTERNAL_API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:8000/api/v1";

interface SitemapApiPayload {
  jobs: { slug: string; lastmod: string | null }[];
  articles: { slug: string; lastmod: string | null }[];
  exams: { slug: string; lastmod: string | null }[];
}

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    "",
    "/jobs",
    "/jobs/government",
    "/jobs/private",
    "/jobs/it-software",
    "/jobs/banking",
    "/jobs/healthcare",
    "/jobs/engineering",
    "/jobs/internships",
    "/articles",
    "/exams",
    "/about",
    "/contact",
    "/privacy-policy",
    "/terms",
  ];

  const entries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" || route.startsWith("/jobs") ? "daily" : "weekly",
    priority: route === "" ? 1.0 : route.startsWith("/jobs") ? 0.9 : 0.7,
  }));

  try {
    const res = await fetch(`${INTERNAL_API}/sitemap-data`, {
      next: { revalidate: 300 },
    });
    if (res.ok) {
      const data = (await res.json()) as SitemapApiPayload;
      for (const job of data.jobs) {
        entries.push({
          url: `${SITE_URL}/jobs/${job.slug}`,
          lastModified: job.lastmod ? new Date(job.lastmod) : new Date(),
          changeFrequency: "daily",
          priority: 0.8,
        });
      }
      for (const article of data.articles) {
        entries.push({
          url: `${SITE_URL}/articles/${article.slug}`,
          lastModified: article.lastmod ? new Date(article.lastmod) : new Date(),
          changeFrequency: "monthly",
          priority: 0.7,
        });
      }
      for (const exam of data.exams) {
        entries.push({
          url: `${SITE_URL}/exams/${exam.slug}`,
          lastModified: exam.lastmod ? new Date(exam.lastmod) : new Date(),
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
      return entries;
    }
  } catch {
    // Fallback to static published fixtures if backend isn't reachable during isolated build.
  }

  for (const job of PUBLISHED_JOBS) {
    entries.push({
      url: `${SITE_URL}/jobs/${job.slug}`,
      lastModified: new Date(`${job.postedDate}T00:00:00Z`),
      changeFrequency: "daily",
      priority: 0.8,
    });
  }
  for (const article of MOCK_ARTICLES) {
    entries.push({
      url: `${SITE_URL}/articles/${article.slug}`,
      lastModified: new Date(`${article.publishedDate}T00:00:00Z`),
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }
  for (const exam of MOCK_EXAMS) {
    entries.push({
      url: `${SITE_URL}/exams/${exam.slug}`,
      lastModified: new Date(`${exam.notificationDate}T00:00:00Z`),
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }
  return entries;
}
