import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Banking Jobs",
  description: "Probationary officer, clerk, digital banking, and finance roles.",
};

export default function BankingJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading banking jobs...</div>}>
      <JobsExplorer
        title="Banking Jobs"
        subtitle="Public-sector and cooperative banking recruitment notices plus financial operations openings."
        lockedCategory="banking"
      />
    </Suspense>
  );
}
