import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about VoicePilot AI Jobs Portal, our verification standards, and our voice-first accessibility mission.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">About VoicePilot AI Jobs Portal</h1>
      <p className="mt-4 text-base leading-relaxed text-slate-700">
        VoicePilot AI Jobs Portal is built around a simple goal: make discovering verified job
        notifications, understanding eligibility criteria, and reading career guidance faster and
        more accessible through natural voice interaction—while preserving full click-and-type
        workflows for every visitor.
      </p>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Editorial &amp; Verification Standards</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
            <li>Every job listing links directly to an official employer or government source.</li>
            <li>Salary ranges are displayed only when officially stated—never fabricated.</li>
            <li>Career articles and exam guides are written to be genuinely practical and original.</li>
            <li>Expired listings are archived promptly so visitors do not waste time on closed roles.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Human-Controlled AI</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
            <li>Voice searches run against structured database filters—not guesswork.</li>
            <li>The assistant never submits job applications without you.</li>
            <li>Administrative publishing and edits require explicit confirmation before saving.</li>
          </ul>
        </section>
      </div>

      <p className="mt-8 text-sm text-slate-600">
        Spot an outdated deadline or want to share feedback?{" "}
        <Link href="/contact" className="font-semibold text-indigo-600 hover:text-indigo-700">
          Contact our team →
        </Link>
      </p>
    </div>
  );
}
