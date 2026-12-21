import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms of use and official-source verification notice for VoicePilot AI Jobs Portal.",
};

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-sm leading-7 text-slate-700 sm:px-6">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Terms &amp; Conditions</h1>
        <p className="mt-1 text-xs text-slate-500">Draft baseline — review before public production launch.</p>
      </header>
      <section>
        <h2 className="text-lg font-bold text-slate-900">1. Informational Purpose &amp; Verification</h2>
        <p className="mt-2">
          VoicePilot AI Jobs Portal aggregates and explains job notifications and exam updates for
          informational purposes. We are not a recruitment agency or government authority. Always
          verify eligibility, fees, and closing dates on the official employer or conducting-body
          portal linked from each listing.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-bold text-slate-900">2. Acceptable Use</h2>
        <p className="mt-2">
          Visitors agree not to abuse APIs, attempt unauthorized access to administrative tools,
          or submit false/harmful content through contact or account forms.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-bold text-slate-900">3. External Links</h2>
        <p className="mt-2">
          Application buttons link to external official websites. VoicePilot does not control the
          availability, privacy practices, or hiring decisions of third-party organizations.
        </p>
      </section>
    </article>
  );
}
