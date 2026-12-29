"use client";

import { useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

interface ApplyFormProps {
  jobSlug: string;
  jobTitle: string;
}

export function ApplyForm({ jobSlug, jobTitle }: ApplyFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [coverNote, setCoverNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/auth/me`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((user: { full_name?: string; email?: string } | null) => {
        if (user?.full_name) setFullName(user.full_name);
        if (user?.email) setEmail(user.email);
      })
      .catch(() => undefined);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!confirmed) {
      setError("Please check the confirmation box before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/applications`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_slug: jobSlug,
          full_name: fullName,
          email,
          phone: phone || null,
          resume_url: resumeUrl || null,
          cover_note: coverNote || null,
          confirmed: true,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { detail?: string };
        setError(body.detail ?? `Could not submit application (${res.status}).`);
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Network error while submitting application.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
        <p className="text-sm font-bold">Application Submitted!</p>
        <p className="mt-1 text-xs">
          Your application for <span className="font-semibold">{jobTitle}</span> has been saved
          in PostgreSQL with status <span className="font-semibold">submitted</span>.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5"
    >
      <div>
        <h3 className="text-sm font-bold text-slate-900">Apply Directly on VoicePilot</h3>
        <p className="mt-0.5 text-xs text-slate-600">
          Review your details and confirm explicitly before submitting.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="apply-name" className="block text-xs font-semibold text-slate-700">
            Full Name
          </label>
          <input
            id="apply-name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="apply-email" className="block text-xs font-semibold text-slate-700">
            Email
          </label>
          <input
            id="apply-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="apply-phone" className="block text-xs font-semibold text-slate-700">
            Phone (optional)
          </label>
          <input
            id="apply-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="apply-resume" className="block text-xs font-semibold text-slate-700">
            Resume Link (https://, optional)
          </label>
          <input
            id="apply-resume"
            type="url"
            placeholder="https://drive.google.com/..."
            value={resumeUrl}
            onChange={(e) => setResumeUrl(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label htmlFor="apply-note" className="block text-xs font-semibold text-slate-700">
          Short Cover Note (optional)
        </label>
        <textarea
          id="apply-note"
          rows={3}
          value={coverNote}
          onChange={(e) => setCoverNote(e.target.value)}
          placeholder="Briefly highlight why you fit this role..."
          className="focus-ring mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        <span>I confirm these details are accurate and want to submit my application.</span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="focus-ring rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
      >
        {submitting ? "Submitting..." : "Submit Application"}
      </button>
    </form>
  );
}
