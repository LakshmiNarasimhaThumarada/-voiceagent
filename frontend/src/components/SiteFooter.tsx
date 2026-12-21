import Link from "next/link";
import { CATEGORIES } from "@/lib/mock-data";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
                VP
              </span>
              <span className="text-base font-bold text-slate-900">VoicePilot AI Jobs</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              A voice-first career portal focused on verified job notifications, transparent
              eligibility details, official apply links, and original career guidance.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Job Categories</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {CATEGORIES.map((cat) => (
                <li key={cat.slug}>
                  <Link href={cat.href} className="transition hover:text-indigo-600">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Resources</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/jobs" className="transition hover:text-indigo-600">
                  Latest Jobs
                </Link>
              </li>
              <li>
                <Link href="/articles" className="transition hover:text-indigo-600">
                  Career Articles
                </Link>
              </li>
              <li>
                <Link href="/exams" className="transition hover:text-indigo-600">
                  Exam Notifications &amp; Guides
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="transition hover:text-indigo-600">
                  Job Seeker Dashboard
                </Link>
              </li>
              <li>
                <Link href="/admin" className="transition hover:text-indigo-600">
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Portal &amp; Policies</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/about" className="transition hover:text-indigo-600">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition hover:text-indigo-600">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="transition hover:text-indigo-600">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition hover:text-indigo-600">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getUTCFullYear()} VoicePilot AI Jobs Portal. All rights reserved.</p>
          <p>
            Phase 2 preview uses structured sample data. Always verify details on the official
            notification link before applying.
          </p>
        </div>
      </div>
    </footer>
  );
}
