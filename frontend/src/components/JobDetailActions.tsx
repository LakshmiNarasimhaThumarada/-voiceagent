"use client";

import { useState } from "react";

export function JobDetailActions({ jobTitle }: { jobTitle: string }) {
  const [saved, setSaved] = useState(false);
  const [voiceNote, setVoiceNote] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setSaved((prev) => !prev)}
        className={`focus-ring rounded-xl border px-4 py-2 text-sm font-semibold transition ${
          saved
            ? "border-indigo-300 bg-indigo-50 text-indigo-700"
            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        {saved ? "Saved to Dashboard" : "Save Job"}
      </button>
      <button
        type="button"
        onClick={() => setVoiceNote((prev) => !prev)}
        className="focus-ring rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
      >
        Ask VoicePilot About This Job
      </button>
      {voiceNote && (
        <p className="w-full rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
          In Phase 7, VoicePilot will automatically summarize eligibility and match for{" "}
          <span className="font-semibold text-slate-800">{jobTitle}</span> using live session
          context.
        </p>
      )}
    </div>
  );
}
