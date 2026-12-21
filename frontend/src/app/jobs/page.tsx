import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Latest Jobs",
  description:
    "Browse and filter all verified government, private, IT, banking, healthcare, engineering, and internship opportunities.",
};

export default function LatestJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading jobs...</div>}>
      <JobsExplorer
        title="Latest Jobs"
        subtitle="Filter by keyword, sector, category, work mode, city, minimum salary (LPA), fresher eligibility, or deadline."
      />
    </Suspense>
  );
}
