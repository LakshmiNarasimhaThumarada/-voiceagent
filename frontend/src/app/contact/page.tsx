import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Report a job listing update, suggest a guide, or contact the VoicePilot team.",
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Contact Us</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Have a correction for an active job listing, an official notification link to share, or
        feedback on voice accessibility? Send us a message below.
      </p>
      <div className="mt-8">
        <ContactForm />
      </div>
    </div>
  );
}
