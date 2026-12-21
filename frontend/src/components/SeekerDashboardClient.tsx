"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDate } from "@/lib/format";
import { PUBLISHED_JOBS } from "@/lib/mock-data";

type SeekerTab = "overview" | "saved" | "profile" | "history";

export function SeekerDashboardClient() {
  const [tab, setTab] = useState<SeekerTab>("overview");
  const [savedIds, setSavedIds] = useState<string[]>(["job-001", "job-003"]);
  const [education, setEducation] = useState("B.Tech Computer Science");
  const [location, setLocation] = useState("Hyderabad");
  const [workMode, setWorkMode] = useState("remote");
  const [minSalary, setMinSalary] = useState("5");
  const [profileSaved, setProfileSaved] = useState(false);

  const savedJobs = PUBLISHED_JOBS.filter((j) => savedIds.includes(j.id));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Job Seeker Dashboard (Preview)
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">My Career Hub</h1>
        </div>
        <Link
          href="/jobs"
          className="focus-ring w-fit rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Browse more jobs
        </Link>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "saved", label: `Saved Jobs (${savedJobs.length})` },
            { id: "profile", label: "Profile & Preferences" },
            { id: "history", label: "Activity & Voice History" },
          ] as { id: SeekerTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`focus-ring rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === item.id
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "overview" && (
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Saved Jobs</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">{savedJobs.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Preferred Work Mode</p>
              <p className="mt-2 text-2xl font-bold capitalize text-indigo-700">{workMode}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Target Minimum Salary</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">₹{minSalary}+ LPA</p>
            </div>
          </div>
        )}

        {tab === "saved" && (
          <div className="space-y-3">
            {savedJobs.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                No saved jobs yet.
              </p>
            ) : (
              savedJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <Link
                      href={`/jobs/${job.slug}`}
                      className="text-base font-bold text-slate-900 hover:text-indigo-600"
                    >
                      {job.title}
                    </Link>
                    <p className="text-xs text-slate-600">
                      {job.companyName} · {job.locationCity} · Closes {formatDate(job.closingDate)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/jobs/${job.slug}`}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600"
                    >
                      View
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSavedIds((prev) => prev.filter((id) => id !== job.id))}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "profile" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setProfileSaved(true);
            }}
            className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">Match Preferences</h2>
            <p className="text-xs text-slate-500">
              VoicePilot uses these saved preferences in Phase 7 to answer &ldquo;Why does this job
              match me?&rdquo;
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pref-edu" className="block text-xs font-semibold text-slate-700">
                  Education
                </label>
                <input
                  id="pref-edu"
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pref-loc" className="block text-xs font-semibold text-slate-700">
                  Preferred City
                </label>
                <input
                  id="pref-loc"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pref-mode" className="block text-xs font-semibold text-slate-700">
                  Work Mode
                </label>
                <select
                  id="pref-mode"
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                  <option value="any">Any</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-sal" className="block text-xs font-semibold text-slate-700">
                  Minimum Salary (LPA)
                </label>
                <input
                  id="pref-sal"
                  type="number"
                  min={0}
                  value={minSalary}
                  onChange={(e) => setMinSalary(e.target.value)}
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="focus-ring rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Save Preferences
            </button>
            {profileSaved && (
              <p className="text-xs font-medium text-emerald-700">
                Preferences updated locally (API persistence wired in Phase 4).
              </p>
            )}
          </form>
        )}

        {tab === "history" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Recent Activity</h2>
            <ul className="mt-4 divide-y divide-slate-100 text-sm text-slate-700">
              <li className="py-3">
                Viewed <span className="font-semibold">Junior Java Developer (Freshers)</span> — Today
              </li>
              <li className="py-3">
                Saved <span className="font-semibold">Assistant Administrative Officer (2026)</span>{" "}
                — Yesterday
              </li>
              <li className="py-3 text-xs text-slate-500">
                Past VoicePilot conversation transcripts will appear here once Phase 7 is enabled.
              </li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
