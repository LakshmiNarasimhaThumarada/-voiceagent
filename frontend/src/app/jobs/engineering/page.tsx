import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Engineering Jobs",
  description: "Electrical, mechanical, civil, manufacturing, and project engineering roles.",
};

export default function EngineeringJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading engineering jobs...</div>}>
      <JobsExplorer
        title="Engineering Jobs"
        subtitle="Core engineering positions across infrastructure, manufacturing, and industrial teams."
        lockedCategory="engineering"
      />
    </Suspense>
  );
}
