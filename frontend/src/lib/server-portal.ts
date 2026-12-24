import { PUBLISHED_JOBS } from "@/lib/mock-data";

const INTERNAL_API =
  process.env.INTERNAL_API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:8000/api/v1";

export interface ApiCategoryCount {
  id: string;
  slug: string;
  name: string;
  description: string;
  published_count: number;
}

/**
 * Fetches live categories with published counts from FastAPI so empty
 * categories can be hidden from primary navigation (SEO / AdSense hygiene).
 */
export async function fetchPopulatedCategories(): Promise<ApiCategoryCount[]> {
  try {
    const res = await fetch(`${INTERNAL_API}/categories`, { next: { revalidate: 300 } });
    if (!res.ok) return [];
    const data = (await res.json()) as ApiCategoryCount[];
    return data.filter((cat) => cat.published_count > 0);
  } catch {
    return [];
  }
}

export async function fetchPublishedJobCount(): Promise<number> {
  try {
    const res = await fetch(`${INTERNAL_API}/jobs?limit=1`, { next: { revalidate: 120 } });
    if (!res.ok) return PUBLISHED_JOBS.length;
    const data = (await res.json()) as { total: number };
    return data.total;
  } catch {
    return PUBLISHED_JOBS.length;
  }
}
