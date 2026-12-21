"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { daysUntil, formatDate } from "@/lib/format";
import {
  MOCK_ARTICLES,
  MOCK_AUDIT_LOGS,
  MOCK_EXAMS,
  MOCK_JOBS,
  MOCK_PENDING_CONFIRMATIONS,
} from "@/lib/mock-data";

type AdminTab = "overview" | "jobs" | "create" | "content" | "confirmations" | "audit";

export function AdminDashboardClient() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as AdminTab) || "overview";

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [confirmations, setConfirmations] = useState(MOCK_PENDING_CONFIRMATIONS);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const param = searchParams.get("tab") as AdminTab | null;
    if (param) setTab(param);
  }, [searchParams]);

  const pendingJobs = MOCK_JOBS.filter((j) => j.status === "pending");
  const expiringTomorrow = MOCK_JOBS.filter((j) => {
    const d = daysUntil(j.closingDate);
    return j.status === "published" && d !== null && d >= 0 && d <= 1;
  });

  const visibleJobs = MOCK_JOBS.filter((j) => {
    if (statusFilter === "pending") return j.status === "pending";
    if (statusFilter === "published") return j.status === "published";
    if (statusFilter === "expiring") {
      const d = daysUntil(j.closingDate);
      return j.status === "published" && d !== null && d >= 0 && d <= 1;
    }
    return true;
  });

  function resolveConfirmation(id: string, decision: "approved" | "rejected") {
    setConfirmations((prev) => prev.filter((c) => c.id !== id));
    setNotice(
      decision === "approved"
        ? `Confirmation ${id} approved (atomic commit + audit log wired in Phase 5/8).`
        : `Confirmation ${id} rejected — no database changes made.`
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Admin Console (UI Preview — RBAC Enforced in Phase 4/5)
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Portal Operations &amp; CMS
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setTab("create")}
          className="focus-ring w-fit rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          + Create Job Notification
        </button>
      </div>

      {notice && (
        <div className="mt-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-bold">
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "jobs", label: `Job Queue (${MOCK_JOBS.length})` },
            { id: "create", label: "New Job" },
            { id: "content", label: "Articles & Exams" },
            { id: "confirmations", label: `Confirmations (${confirmations.length})` },
            { id: "audit", label: "Audit Log" },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`focus-ring rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Published Jobs</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">
                {MOCK_JOBS.filter((j) => j.status === "published").length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Pending Review</p>
              <p className="mt-2 text-3xl font-extrabold text-amber-600">{pendingJobs.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Expiring Tomorrow</p>
              <p className="mt-2 text-3xl font-extrabold text-rose-600">
                {expiringTomorrow.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Articles &amp; Exam Guides</p>
              <p className="mt-2 text-3xl font-extrabold text-indigo-600">
                {MOCK_ARTICLES.length + MOCK_EXAMS.length}
              </p>
            </div>
          </div>
        )}

        {tab === "jobs" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {[
                { key: "all", label: "All" },
                { key: "pending", label: "Pending Review" },
                { key: "published", label: "Published" },
                { key: "expiring", label: "Expiring Tomorrow" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    statusFilter === f.key
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Job Title</th>
                    <th className="py-2.5 px-3">Sector</th>
                    <th className="py-2.5 px-3">Closing Date</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {visibleJobs.map((job) => (
                    <tr key={job.id}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {job.title}
                        <div className="font-normal text-slate-500">{job.companyName}</div>
                      </td>
                      <td className="py-3 px-3 capitalize text-slate-700">{job.sector}</td>
                      <td className="py-3 px-3 text-slate-700">{formatDate(job.closingDate)}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                            job.status === "published"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {job.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "create" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setNotice("Draft creation previewed (wired to POST /api/v1/admin/jobs in Phase 5).");
              setTab("jobs");
            }}
            className="max-w-3xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">Create Job Notification</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="new-title" className="block text-xs font-semibold text-slate-700">
                  Job Title
                </label>
                <input
                  id="new-title"
                  required
                  placeholder="e.g. Junior Data Analyst"
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="new-company" className="block text-xs font-semibold text-slate-700">
                  Organization / Company
                </label>
                <input
                  id="new-company"
                  required
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="new-sector" className="block text-xs font-semibold text-slate-700">
                  Sector
                </label>
                <select
                  id="new-sector"
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="private">Private</option>
                  <option value="government">Government</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-closing" className="block text-xs font-semibold text-slate-700">
                  Closing Date
                </label>
                <input
                  id="new-closing"
                  type="date"
                  className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="new-url" className="block text-xs font-semibold text-slate-700">
                Official Application URL (https:// required)
              </label>
              <input
                id="new-url"
                type="url"
                required
                placeholder="https://..."
                className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="focus-ring rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Save as Draft
            </button>
          </form>
        )}

        {tab === "content" && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Career Articles</h2>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {MOCK_ARTICLES.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <p className="font-semibold text-slate-900">{a.title}</p>
                    <p className="text-xs text-slate-500">{a.topicLabel}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Exam Guides</h2>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {MOCK_EXAMS.map((e) => (
                  <li key={e.id} className="py-2.5">
                    <p className="font-semibold text-slate-900">{e.title}</p>
                    <p className="text-xs text-slate-500">Closes {formatDate(e.closingDate)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === "confirmations" && (
          <div className="space-y-4">
            {confirmations.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                No pending voice confirmations.
              </p>
            ) : (
              confirmations.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                      2-Step Confirmation Required
                    </span>
                    <span className="text-xs text-amber-800">
                      Expires in {c.expiresInMinutes} min
                    </span>
                  </div>
                  <h2 className="mt-2 text-base font-bold text-slate-900">{c.summary}</h2>
                  <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                      <p className="font-semibold text-slate-500">Before</p>
                      <code className="mt-1 block text-slate-800">{c.beforeValue}</code>
                    </div>
                    <div className="rounded-xl bg-white p-3 ring-1 ring-emerald-200">
                      <p className="font-semibold text-emerald-700">After</p>
                      <code className="mt-1 block text-emerald-900">{c.afterValue}</code>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => resolveConfirmation(c.id, "approved")}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Approve &amp; Commit
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveConfirmation(c.id, "rejected")}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "audit" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Immutable Audit Log</h2>
            <ul className="mt-4 divide-y divide-slate-100 text-xs">
              {MOCK_AUDIT_LOGS.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{entry.action}</span> —{" "}
                    <span className="text-slate-700">{entry.target}</span>
                    <div className="text-slate-500">
                      by {entry.actor} · {entry.timestamp}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      entry.source === "voice_confirmed"
                        ? "bg-indigo-50 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {entry.source === "voice_confirmed" ? "voice_confirmed" : "rest"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
