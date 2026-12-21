"use client";

import Link from "next/link";
import {
  formatDeadlineLabel,
  formatEmploymentType,
  formatExperience,
  formatWorkMode,
} from "@/lib/format";
import type { JobListing } from "@/types/portal";

interface JobCardProps {
  job: JobListing;
  saved?: boolean;
  compared?: boolean;
  onToggleSave?: (id: string) => void;
  onToggleCompare?: (id: string) => void;
}

export function JobCard({
  job,
  saved = false,
  compared = false,
  onToggleSave,
  onToggleCompare,
}: JobCardProps) {
  const deadline = formatDeadlineLabel(job.closingDate);

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                job.sector === "government"
                  ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                  : "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
              }`}
            >
              {job.sector === "government" ? "Government" : "Private"}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {formatWorkMode(job.workMode)}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {formatEmploymentType(job.employmentType)}
            </span>
          </div>

          <span
            className={`text-xs font-semibold ${
              deadline.urgent ? "text-rose-600" : "text-slate-500"
            }`}
          >
            {deadline.text}
          </span>
        </div>

        <h3 className="mt-3 text-lg font-bold tracking-tight text-slate-900">
          <Link href={`/jobs/${job.slug}`} className="focus-ring rounded hover:text-indigo-600">
            {job.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm font-medium text-slate-600">{job.companyName}</p>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-600">
          <div>
            <dt className="text-slate-400">Location</dt>
            <dd className="font-medium text-slate-800">
              {job.locationCity}, {job.locationState}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Experience</dt>
            <dd className="font-medium text-slate-800">
              {formatExperience(job.expMinYears, job.expMaxYears)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Salary / Stipend</dt>
            <dd className="font-medium text-slate-800">
              {job.salaryDisplay ?? "Not disclosed"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Category</dt>
            <dd className="font-medium text-slate-800">{job.categoryName}</dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {job.qualificationTags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2">
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(job.id)}
              className={`focus-ring rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                saved
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {saved ? "Saved" : "Save"}
            </button>
          )}
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(job.id)}
              className={`focus-ring rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                compared
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {compared ? "Comparing" : "Compare"}
            </button>
          )}
        </div>

        <Link
          href={`/jobs/${job.slug}`}
          className="focus-ring inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
        >
          View details
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
