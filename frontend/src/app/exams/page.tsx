import type { Metadata } from "next";
import Link from "next/link";
import { formatDate, formatDeadlineLabel } from "@/lib/format";
import { MOCK_EXAMS } from "@/lib/mock-data";

export const metadata: Metadata = {
  title: "Exam Notifications & Guides",
  description:
    "Government and competitive exam timelines, eligibility explainers, syllabus breakdowns, and preparation steps.",
};

export default function ExamsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
          Competitive Exams
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
          Exam Notifications &amp; Guides
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Clear summaries of exam patterns, eligibility criteria, closing dates, and structured
          preparation roadmaps linked to official notifications.
        </p>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {MOCK_EXAMS.map((exam) => {
          const deadline = formatDeadlineLabel(exam.closingDate);
          return (
            <article
              key={exam.id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-amber-300 hover:shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
                  {exam.category}
                </span>
                <span className={deadline.urgent ? "font-semibold text-rose-600" : "text-slate-500"}>
                  {deadline.text}
                </span>
              </div>

              <h2 className="mt-3 text-xl font-bold text-slate-900">
                <Link href={`/exams/${exam.slug}`} className="focus-ring rounded hover:text-indigo-600">
                  {exam.title}
                </Link>
              </h2>
              <p className="mt-0.5 text-sm font-medium text-slate-600">{exam.conductingBody}</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{exam.summary}</p>

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <dt className="text-slate-500">Exam Date</dt>
                  <dd className="font-semibold text-slate-900">{formatDate(exam.examDate)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Last Date to Apply</dt>
                  <dd className="font-semibold text-slate-900">{formatDate(exam.closingDate)}</dd>
                </div>
              </dl>

              <div className="mt-5 flex items-center justify-between">
                <a
                  href={exam.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Official portal ↗
                </a>
                <Link
                  href={`/exams/${exam.slug}`}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600"
                >
                  Read exam guide →
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
