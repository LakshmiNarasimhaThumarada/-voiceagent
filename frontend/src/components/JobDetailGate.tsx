"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

interface JobDetailGateProps {
  slug: string;
  jobTitle: string;
  companyName: string;
  children: React.ReactNode;
}

export function JobDetailGate({ slug, jobTitle, companyName, children }: JobDetailGateProps) {
  const [status, setStatus] = useState<"checking" | "authenticated" | "guest">("checking");

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/auth/me`, { credentials: "include" })
      .then((res) => {
        if (!active) return;
        setStatus(res.ok ? "authenticated" : "guest");
      })
      .catch(() => {
        if (active) setStatus("guest");
      });
    return () => {
      active = false;
    };
  }, []);

  if (status === "checking") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center text-sm text-slate-500">
        Checking your login status...
      </div>
    );
  }

  if (status === "guest") {
    const returnTo = encodeURIComponent(`/jobs/${slug}`);
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-indigo-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <svg
              className="h-6 w-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Member Access Required
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            Sign in to view full job details
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Create a free account or sign in to view complete eligibility requirements, role
            responsibilities, salary details, and the official application link for{" "}
            <span className="font-semibold text-slate-900">{jobTitle}</span> at{" "}
            <span className="font-semibold text-slate-900">{companyName}</span>.
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/login?next=${returnTo}`}
              className="focus-ring rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Sign in to View Details
            </Link>
            <Link
              href={`/register?next=${returnTo}`}
              className="focus-ring rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Create Free Account
            </Link>
          </div>

          <p className="mt-6 text-xs text-slate-500">
            <Link href="/jobs" className="font-medium text-indigo-600 hover:text-indigo-700">
              ← Back to job listings
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
