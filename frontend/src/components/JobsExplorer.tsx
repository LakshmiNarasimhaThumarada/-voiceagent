"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { JobCard } from "@/components/JobCard";
import { formatDate, formatExperience, formatWorkMode } from "@/lib/format";
import { CATEGORIES, filterMockJobs, PUBLISHED_JOBS } from "@/lib/mock-data";
import type { CategorySlug, JobListing, JobSector, WorkMode } from "@/types/portal";

interface JobsExplorerProps {
  title: string;
  subtitle: string;
  lockedSector?: JobSector;
  lockedCategory?: Exclude<CategorySlug, "government" | "private">;
}

export function JobsExplorer({
  title,
  subtitle,
  lockedSector,
  lockedCategory,
}: JobsExplorerProps) {
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [sector, setSector] = useState<JobSector | "all">(
    lockedSector ?? ((searchParams.get("sector") as JobSector) || "all")
  );
  const [category, setCategory] = useState<string>(
    lockedCategory ?? (searchParams.get("category") || "all")
  );
  const [workMode, setWorkMode] = useState<WorkMode | "all">(
    (searchParams.get("mode") as WorkMode) || "all"
  );
  const [location, setLocation] = useState(searchParams.get("location") ?? "");
  const [minSalary, setMinSalary] = useState<string>(searchParams.get("minSalary") ?? "");
  const [freshersOnly, setFreshersOnly] = useState(searchParams.get("freshers") === "1");
  const [closingWithin, setClosingWithin] = useState<string>(searchParams.get("closing") ?? "");
  const [sort, setSort] = useState<"latest" | "closing_soon" | "salary_desc">("latest");

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Sync URL query updates (e.g. clicking VoiceDock sample commands)
  useEffect(() => {
    const qParam = searchParams.get("q");
    const modeParam = searchParams.get("mode") as WorkMode | null;
    const locParam = searchParams.get("location");
    const salParam = searchParams.get("minSalary");
    const freshParam = searchParams.get("freshers");
    const closeParam = searchParams.get("closing");

    if (qParam !== null) setQuery(qParam);
    if (modeParam) setWorkMode(modeParam);
    if (locParam !== null) setLocation(locParam);
    if (salParam !== null) setMinSalary(salParam);
    if (freshParam !== null) setFreshersOnly(freshParam === "1");
    if (closeParam !== null) setClosingWithin(closeParam);
  }, [searchParams]);

  const filteredJobs = useMemo(
    () =>
      filterMockJobs(PUBLISHED_JOBS, {
        q: query,
        sector: lockedSector ?? sector,
        category: lockedCategory ?? category,
        workMode,
        location,
        salaryMinLpa: minSalary ? Number(minSalary) : null,
        freshersOnly,
        closingWithinDays: closingWithin ? Number(closingWithin) : null,
        sort,
      }),
    [
      query,
      lockedSector,
      sector,
      lockedCategory,
      category,
      workMode,
      location,
      minSalary,
      freshersOnly,
      closingWithin,
      sort,
    ]
  );

  const comparedJobs: JobListing[] = useMemo(
    () => PUBLISHED_JOBS.filter((j) => compareIds.includes(j.id)),
    [compareIds]
  );

  function toggleSave(id: string) {
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  function resetFilters() {
    setQuery("");
    if (!lockedSector) setSector("all");
    if (!lockedCategory) setCategory("all");
    setWorkMode("all");
    setLocation("");
    setMinSalary("");
    setFreshersOnly(false);
    setClosingWithin("");
    setSort("latest");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Verified Job Listings
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.slice(0, 4).map((cat) => (
            <Link
              key={cat.slug}
              href={cat.href}
              className="focus-ring rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
            >
              {cat.shortName}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Filters Sidebar */}
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Filter Jobs</h2>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Reset
            </button>
          </div>

          <div className="mt-4 space-y-4 text-sm">
            <div>
              <label htmlFor="filter-q" className="block text-xs font-medium text-slate-700">
                Keyword / Role / Skill
              </label>
              <input
                id="filter-q"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Java, Python, Nurse..."
                className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {!lockedSector && (
              <div>
                <label htmlFor="filter-sector" className="block text-xs font-medium text-slate-700">
                  Sector
                </label>
                <select
                  id="filter-sector"
                  value={sector}
                  onChange={(e) => setSector(e.target.value as JobSector | "all")}
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All sectors</option>
                  <option value="government">Government</option>
                  <option value="private">Private</option>
                </select>
              </div>
            )}

            {!lockedCategory && (
              <div>
                <label
                  htmlFor="filter-category"
                  className="block text-xs font-medium text-slate-700"
                >
                  Category
                </label>
                <select
                  id="filter-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All categories</option>
                  <option value="it-software">IT &amp; Software</option>
                  <option value="banking">Banking</option>
                  <option value="healthcare">Healthcare</option>
                  <option value="engineering">Engineering</option>
                  <option value="internships">Internships</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="filter-mode" className="block text-xs font-medium text-slate-700">
                Work Mode
              </label>
              <select
                id="filter-mode"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value as WorkMode | "all")}
                className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="all">Any mode</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-loc" className="block text-xs font-medium text-slate-700">
                City / State
              </label>
              <input
                id="filter-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Hyderabad, Bengaluru"
                className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="filter-salary" className="block text-xs font-medium text-slate-700">
                Minimum Salary (LPA)
              </label>
              <select
                id="filter-salary"
                value={minSalary}
                onChange={(e) => setMinSalary(e.target.value)}
                className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Any (incl. not disclosed)</option>
                <option value="3">₹3+ LPA</option>
                <option value="5">₹5+ LPA</option>
                <option value="7">₹7+ LPA</option>
                <option value="10">₹10+ LPA</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-closing" className="block text-xs font-medium text-slate-700">
                Application Deadline
              </label>
              <select
                id="filter-closing"
                value={closingWithin}
                onChange={(e) => setClosingWithin(e.target.value)}
                className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Any deadline</option>
                <option value="1">Closing tomorrow</option>
                <option value="7">Closing this week (7 days)</option>
                <option value="15">Next 15 days</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={freshersOnly}
                onChange={(e) => setFreshersOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Freshers eligible (0 yrs exp)
            </label>
          </div>
        </aside>

        {/* Results */}
        <section aria-label="Job results">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-sm text-slate-600">
              Showing <span className="font-bold text-slate-900">{filteredJobs.length}</span>{" "}
              {filteredJobs.length === 1 ? "job" : "jobs"}
              {savedIds.length > 0 && (
                <span className="ml-2 text-xs text-indigo-600">({savedIds.length} saved)</span>
              )}
            </p>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-jobs" className="text-xs font-medium text-slate-500">
                Sort:
              </label>
              <select
                id="sort-jobs"
                value={sort}
                onChange={(e) =>
                  setSort(e.target.value as "latest" | "closing_soon" | "salary_desc")
                }
                className="focus-ring rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="latest">Latest posted</option>
                <option value="closing_soon">Closing soon</option>
                <option value="salary_desc">Highest salary</option>
              </select>
            </div>
          </div>

          {filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <h3 className="text-base font-bold text-slate-900">No jobs match those filters</h3>
              <p className="mt-1 text-sm text-slate-600">
                Try loosening the salary, location, or deadline filters to see more verified roles.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="focus-ring mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  saved={savedIds.includes(job.id)}
                  compared={compareIds.includes(job.id)}
                  onToggleSave={toggleSave}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Comparison Tray */}
      {compareIds.length > 0 && (
        <div className="fixed bottom-5 left-5 z-40 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-900 px-4 py-3 text-white shadow-xl">
          <span className="text-xs font-medium">
            {compareIds.length}/3 selected for comparison
          </span>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            disabled={compareIds.length < 2}
            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Compare now
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-xs text-slate-300 hover:text-white"
          >
            Clear
          </button>
        </div>
      )}

      {/* Side-by-side Compare Modal */}
      {compareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compare selected jobs"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Side-by-Side Job Comparison ({comparedJobs.length})
              </h2>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="focus-ring rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="py-3 pr-4 text-xs font-semibold uppercase text-slate-500">
                      Field
                    </th>
                    {comparedJobs.map((job) => (
                      <th key={job.id} className="py-3 px-4 font-bold text-slate-900">
                        {job.title}
                        <div className="text-xs font-normal text-slate-500">{job.companyName}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Sector</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4 capitalize">
                        {j.sector}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Work Mode</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4">
                        {formatWorkMode(j.workMode)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Location</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4">
                        {j.locationCity}, {j.locationState}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Salary</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4 font-medium">
                        {j.salaryDisplay ?? "Not disclosed"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Experience</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4">
                        {formatExperience(j.expMinYears, j.expMaxYears)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Closing Date</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4">
                        {formatDate(j.closingDate)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-semibold text-slate-600">Eligibility</td>
                    {comparedJobs.map((j) => (
                      <td key={j.id} className="py-3 px-4 text-slate-600">
                        {j.eligibilitySummary}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
