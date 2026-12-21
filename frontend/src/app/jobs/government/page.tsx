import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Government Jobs",
  description: "Central, state, PSU, and judicial recruitment notifications with official links.",
};

export default function GovernmentJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading government jobs...</div>}>
      <JobsExplorer
        title="Government Jobs"
        subtitle="Official public-sector and administrative recruitment notifications with deadlines and eligibility breakdowns."
        lockedSector="government"
      />
    </Suspense>
  );
}
