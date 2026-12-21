import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate } from "@/lib/format";
import { MOCK_EXAMS } from "@/lib/mock-data";

export function generateStaticParams() {
  return MOCK_EXAMS.map((exam) => ({ slug: exam.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const exam = MOCK_EXAMS.find((e) => e.slug === slug);
  if (!exam) return { title: "Exam Guide Not Found" };
  return { title: exam.title, description: exam.summary };
}

export default async function ExamDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const exam = MOCK_EXAMS.find((e) => e.slug === slug);
  if (!exam) notFound();

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <Link href="/exams" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
        ← Back to Exam Guides
      </Link>

      <header className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
          {exam.category}
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">{exam.title}</h1>
        <p className="mt-1 text-base font-medium text-slate-600">{exam.conductingBody}</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-700">{exam.summary}</p>

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">Notification Date</dt>
            <dd className="font-semibold text-slate-900">{formatDate(exam.notificationDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Closing Date</dt>
            <dd className="font-semibold text-rose-600">{formatDate(exam.closingDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Expected Exam Date</dt>
            <dd className="font-semibold text-slate-900">{formatDate(exam.examDate)}</dd>
          </div>
        </dl>
      </header>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Eligibility &amp; Pattern</h2>
          <p className="mt-2 text-sm text-slate-700">{exam.eligibilityText}</p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-700">
            {exam.highlights.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Preparation Roadmap</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
            {exam.prepSteps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
          <a
            href={exam.officialUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="focus-ring mt-6 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Open Official Exam Portal ↗
          </a>
        </section>
      </div>
    </article>
  );
}
