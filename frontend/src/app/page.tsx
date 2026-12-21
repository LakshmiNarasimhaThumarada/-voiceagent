import Link from "next/link";
import { JobCard } from "@/components/JobCard";
import { formatDate } from "@/lib/format";
import { CATEGORIES, MOCK_ARTICLES, MOCK_EXAMS, PUBLISHED_JOBS } from "@/lib/mock-data";

export default function HomePage() {
  const latestJobs = PUBLISHED_JOBS.slice(0, 6);
  const closingSoonJobs = [...PUBLISHED_JOBS]
    .filter((j) => j.closingDate !== null)
    .sort((a, b) => (a.closingDate ?? "").localeCompare(b.closingDate ?? ""))
    .slice(0, 3);

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-indigo-50/70 via-white to-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-indigo-100/80 px-3 py-1 text-xs font-semibold text-indigo-700">
              Voice-First Career Portal
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Find Verified Jobs With{" "}
              <span className="text-indigo-600">Voice or Clicks</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Explore government &amp; private opportunities, check real eligibility requirements,
              compare roles side by side, and read original career &amp; exam guides.
            </p>

            <form
              action="/jobs"
              method="GET"
              className="mt-8 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg sm:flex-row"
            >
              <label htmlFor="hero-search" className="sr-only">
                Search jobs, skills, or cities
              </label>
              <input
                id="hero-search"
                name="q"
                type="search"
                placeholder='Try "Java freshers", "Python", or "Hyderabad"...'
                className="focus-ring flex-1 rounded-xl px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="focus-ring rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Search Jobs
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
              <span>Popular voice searches:</span>
              <Link
                href="/jobs?q=Java&freshers=1"
                className="rounded-full bg-white px-3 py-1 font-medium text-slate-700 ring-1 ring-slate-200 hover:ring-indigo-300 hover:text-indigo-700"
              >
                &ldquo;Java freshers&rdquo;
              </Link>
              <Link
                href="/jobs?mode=remote&location=Hyderabad"
                className="rounded-full bg-white px-3 py-1 font-medium text-slate-700 ring-1 ring-slate-200 hover:ring-indigo-300 hover:text-indigo-700"
              >
                &ldquo;Remote Hyderabad&rdquo;
              </Link>
              <Link
                href="/jobs?minSalary=5"
                className="rounded-full bg-white px-3 py-1 font-medium text-slate-700 ring-1 ring-slate-200 hover:ring-indigo-300 hover:text-indigo-700"
              >
                &ldquo;Above 5 LPA&rdquo;
              </Link>
              <Link
                href="/jobs/government?closing=7"
                className="rounded-full bg-white px-3 py-1 font-medium text-slate-700 ring-1 ring-slate-200 hover:ring-indigo-300 hover:text-indigo-700"
              >
                &ldquo;Govt closing this week&rdquo;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Browse by Category</h2>
            <p className="mt-1 text-sm text-slate-600">
              Focused sections with verified listings and official application links.
            </p>
          </div>
          <Link href="/jobs" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
            All jobs →
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={cat.href}
              className="focus-ring group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
            >
              <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600">
                {cat.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{cat.description}</p>
              <span className="mt-3 inline-block text-xs font-semibold text-indigo-600">
                Explore →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Latest Jobs */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Latest Verified Opportunities
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Salary is shown only when officially stated—never estimated or fabricated.
            </p>
          </div>
          <Link href="/jobs" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
            View all →
          </Link>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {latestJobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      </section>

      {/* Closing Soon Banner */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-slate-900 p-6 text-white sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Deadlines Approaching
              </p>
              <h2 className="mt-1 text-2xl font-bold">Closing Soon</h2>
            </div>
            <Link
              href="/jobs?closing=7"
              className="text-sm font-semibold text-indigo-300 hover:text-indigo-200"
            >
              See all closing this week →
            </Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {closingSoonJobs.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.slug}`}
                className="rounded-2xl border border-slate-700/80 bg-slate-800/80 p-4 transition hover:border-indigo-400"
              >
                <p className="text-xs font-semibold text-amber-300">
                  Closes {formatDate(job.closingDate)}
                </p>
                <h3 className="mt-1 text-sm font-bold text-white">{job.title}</h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  {job.companyName} · {job.locationCity}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Original Career Articles + Exam Guides */}
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">Original Career Articles</h2>
            <Link
              href="/articles"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All articles →
            </Link>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {MOCK_ARTICLES.map((article) => (
              <article key={article.id} className="py-4 first:pt-0 last:pb-0">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                  {article.topicLabel} · {article.readTimeMinutes} min read
                </span>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  <Link href={`/articles/${article.slug}`} className="hover:text-indigo-600">
                    {article.title}
                  </Link>
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{article.excerpt}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">Exam Notifications &amp; Guides</h2>
            <Link
              href="/exams"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All exams →
            </Link>
          </div>
          <div className="mt-4 space-y-4">
            {MOCK_EXAMS.map((exam) => (
              <article
                key={exam.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-amber-700">{exam.category}</span>
                  <span className="text-slate-500">Closes {formatDate(exam.closingDate)}</span>
                </div>
                <h3 className="mt-1 text-sm font-bold text-slate-900">
                  <Link href={`/exams/${exam.slug}`} className="hover:text-indigo-600">
                    {exam.title}
                  </Link>
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{exam.summary}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
