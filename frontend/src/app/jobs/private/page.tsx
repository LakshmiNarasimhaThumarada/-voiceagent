import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Private Jobs",
  description: "Verified private sector corporate, startup, and technology openings.",
};

export default function PrivateJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading private jobs...</div>}>
      <JobsExplorer
        title="Private Jobs"
        subtitle="Full-time, hybrid, and remote opportunities across private sector employers."
        lockedSector="private"
      />
    </Suspense>
  );
}
