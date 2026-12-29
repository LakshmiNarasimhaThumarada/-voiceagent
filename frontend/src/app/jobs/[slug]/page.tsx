import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplyForm } from "@/components/ApplyForm";
import { JobCard } from "@/components/JobCard";
import { JobDetailActions } from "@/components/JobDetailActions";
import { JobDetailGate } from "@/components/JobDetailGate";
import {
  formatDate,
  formatDeadlineLabel,
  formatEmploymentType,
  formatExperience,
  formatWorkMode,
} from "@/lib/format";
import { PUBLISHED_JOBS } from "@/lib/mock-data";

export function generateStaticParams() {
  return PUBLISHED_JOBS.map((job) => ({ slug: job.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const job = PUBLISHED_JOBS.find((j) => j.slug === slug);
  if (!job) return { title: "Job Not Found" };
  return {
    title: `${job.title} — ${job.companyName}`,
    description: job.eligibilitySummary,
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const job = PUBLISHED_JOBS.find((j) => j.slug === slug);
  if (!job) notFound();

  const deadline = formatDeadlineLabel(job.closingDate);
  const related = PUBLISHED_JOBS.filter(
    (j) => j.id !== job.id && (j.categorySlug === job.categorySlug || j.sector === job.sector)
  ).slice(0, 3);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: `${job.eligibilitySummary} ${job.descriptionParagraphs.join(" ")}`,
    datePosted: job.postedDate,
    ...(job.closingDate ? { validThrough: job.closingDate } : {}),
    employmentType: job.employmentType.toUpperCase(),
    hiringOrganization: {
      "@type": "Organization",
      name: job.companyName,
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: job.locationCity,
        addressRegion: job.locationState,
        addressCountry: job.locationCountry,
      },
    },
    ...(job.workMode === "remote" ? { jobLocationType: "TELECOMMUTE" } : {}),
  };

  return (
    <JobDetailGate slug={job.slug} jobTitle={job.title} companyName={job.companyName}>
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav className="mb-6 text-xs text-slate-500" aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-indigo-600">
              Home
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <Link href="/jobs" className="hover:text-indigo-600">
              Jobs
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li className="font-medium text-slate-800">{job.title}</li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  job.sector === "government"
                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                    : "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                }`}
              >
                {job.sector === "government" ? "Government" : "Private"}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {job.categoryName}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {formatWorkMode(job.workMode)}
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {formatEmploymentType(job.employmentType)}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {job.title}
            </h1>
            <p className="mt-1 text-base font-medium text-slate-600">{job.companyName}</p>

            <div className="mt-5">
              <JobDetailActions jobTitle={job.title} />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">Eligibility Summary</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{job.eligibilitySummary}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {job.qualificationTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200"
                >
                  {tag}
                </span>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">Role Overview</h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-700">
              {job.descriptionParagraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            <h3 className="mt-6 text-base font-bold text-slate-900">Key Responsibilities</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
              {job.responsibilities.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>

          <section
            id="apply"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <h2 className="text-lg font-bold text-slate-900">How to Apply</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
              {job.howToApplySteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>

            <ApplyForm jobSlug={job.slug} jobTitle={job.title} />

            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="focus-ring inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Open Official Application Page ↗
              </a>
              <a
                href={job.officialNotificationUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="focus-ring inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                View Official Notification ↗
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              VoicePilot never submits applications on your behalf. Always double-check eligibility
              and deadlines on the employer&rsquo;s official domain.
            </p>
          </section>
        </div>

        {/* Sticky Sidebar */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Job Snapshot
            </h2>
            <dl className="mt-4 divide-y divide-slate-100 text-sm">
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Company</dt>
                <dd className="text-right font-semibold text-slate-900">{job.companyName}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Location</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {job.locationCity}, {job.locationState}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Work Mode</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {formatWorkMode(job.workMode)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Experience</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {formatExperience(job.expMinYears, job.expMaxYears)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Salary</dt>
                <dd className="text-right font-semibold text-slate-900">
                  {job.salaryDisplay ?? "Not disclosed"}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Posted</dt>
                <dd className="text-right font-medium text-slate-700">
                  {formatDate(job.postedDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-slate-500">Closing Date</dt>
                <dd
                  className={`text-right font-bold ${
                    deadline.urgent ? "text-rose-600" : "text-slate-900"
                  }`}
                >
                  {formatDate(job.closingDate)}
                </dd>
              </div>
            </dl>

            <a
              href="#apply"
              className="focus-ring mt-5 block w-full rounded-xl bg-slate-900 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-600"
            >
              Go to Application Steps
            </a>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-14">
          <h2 className="text-xl font-bold text-slate-900">Related Opportunities</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {related.map((item) => (
              <JobCard key={item.id} job={item} />
            ))}
          </div>
        </section>
      )}
    </div>
    </JobDetailGate>
  );
}
