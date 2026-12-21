"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const QUICK_COMMANDS = [
  { label: "Find Java developer jobs for freshers", href: "/jobs?q=Java&freshers=1" },
  { label: "Remote jobs in Hyderabad", href: "/jobs?mode=remote&location=Hyderabad" },
  { label: "Salaries above 5 LPA", href: "/jobs?minSalary=5" },
  { label: "Government jobs closing this week", href: "/jobs/government?closing=7" },
  { label: "Open career articles", href: "/articles" },
  { label: "Open admin pending queue", href: "/admin?tab=jobs" },
];

export function VoiceDock() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="VoicePilot Assistant preview"
          className="w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:w-96"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                VoicePilot Assistant
              </p>
              <h2 className="text-sm font-bold text-slate-900">
                UI Preview — Live Voice in Phase 6
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close voice assistant panel"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            In Phase 6–8, this dock connects to OpenAI Realtime API (WebRTC) and dispatches typed{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-800">
              ui.*
            </code>{" "}
            commands. Click any sample command below to preview the exact navigation flow today:
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd.label}
                type="button"
                onClick={() => {
                  router.push(cmd.href);
                  setOpen(false);
                }}
                className="focus-ring flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700"
              >
                <span>&ldquo;{cmd.label}&rdquo;</span>
                <span aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="focus-ring inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-700"
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        {open ? "Hide Voice" : "Try Voice"}
      </button>
    </div>
  );
}
