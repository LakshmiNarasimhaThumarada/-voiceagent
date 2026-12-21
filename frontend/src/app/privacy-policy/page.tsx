import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How VoicePilot AI Jobs Portal handles visitor data, voice sessions, and cookies.",
};

export default function PrivacyPolicyPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-sm leading-7 text-slate-700 sm:px-6">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Privacy Policy</h1>
        <p className="mt-1 text-xs text-slate-500">Draft baseline — update with legal contact details before production launch.</p>
      </header>
      <section>
        <h2 className="text-lg font-bold text-slate-900">1. Information We Collect</h2>
        <p className="mt-2">
          Guest visitors can browse job listings and guides without creating an account. Registered
          job seekers provide account credentials (stored using strong password hashing) and
          optional profile preferences to personalize matches and saved jobs.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-bold text-slate-900">2. Voice Sessions &amp; Audio Privacy</h2>
        <p className="mt-2">
          When you opt in to live voice control, audio streams directly to our realtime voice
          provider using short-lived ephemeral tokens. Raw user audio is never permanently logged
          on our application servers. Text transcripts used for session memory can be cleared by
          ending or deleting your session.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-bold text-slate-900">3. Cookies &amp; Analytics</h2>
        <p className="mt-2">
          We use essential HttpOnly session cookies for authentication and session isolation. If
          advertising services such as Google AdSense are enabled in the future, this policy will
          be updated with explicit disclosures and consent controls.
        </p>
      </section>
    </article>
  );
}
