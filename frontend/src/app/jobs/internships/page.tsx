import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/JobsExplorer";

export const metadata: Metadata = {
  title: "Internship Jobs",
  description: "Paid internships, graduate trainee roles, and apprenticeships for students and freshers.",
};

export default function InternshipsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading internships...</div>}>
      <JobsExplorer
        title="Internships & Trainee Programs"
        subtitle="Entry-level internships and apprenticeships designed for students and recent graduates."
        lockedCategory="internships"
      />
    </Suspense>
  );
}
