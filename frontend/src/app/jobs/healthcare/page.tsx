import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Healthcare Jobs",
  description: "Nursing, clinical data, pharmacy, and hospital operations opportunities.",
};

export default function HealthcareJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading healthcare jobs...</div>}>
      <JobsExplorer
        title="Healthcare Jobs"
        subtitle="Verified medical, clinical research, nursing, and hospital roles."
        lockedCategory="healthcare"
      />
    </Suspense>
  );
}
