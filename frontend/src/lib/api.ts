export interface ReadinessResponse {
  status: "ready" | "degraded";
  checks: {
    postgres: { ok: boolean; error: string | null };
    redis: { ok: boolean; error: string | null };
  };
  ts: string;
}

export async function fetchReadinessServer(): Promise<ReadinessResponse | null> {
  const baseUrl =
    process.env.INTERNAL_API_BASE_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    "http://localhost:8000/api/v1";

  try {
    const res = await fetch(`${baseUrl}/readyz`, {
      cache: "no-store",
    });
    if (!res.ok && res.status !== 503) {
      return null;
    }
    return (await res.json()) as ReadinessResponse;
  } catch {
    return null;
  }
}
