import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "IT & Software Jobs",
  description: "Software developer, backend, frontend, QA, and cloud engineering jobs.",
};

export default function ItSoftwareJobsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading IT &amp; software jobs...</div>}>
      <JobsExplorer
        title="IT & Software Jobs"
        subtitle="Java, Python, FastAPI, React, QA, and cloud roles for freshers and experienced engineers."
        lockedCategory="it-software"
      />
    </Suspense>
  );
}
