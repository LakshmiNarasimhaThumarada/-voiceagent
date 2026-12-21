import type { Metadata } from "next";
import Link from "next/link";
import { formatDate } from "@/lib/format";
import { MOCK_ARTICLES } from "@/lib/mock-data";

export const metadata: Metadata = {
  title: "Career Articles",
  description:
    "Original interview preparation guides, resume checklists, skill roadmaps, and fresher career advice.",
};

export default function ArticlesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Original Guidance
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Career Articles</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Practical, human-reviewed guides on interviews, resumes, skill roadmaps, and reading
          recruitment notifications carefully.
        </p>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {MOCK_ARTICLES.map((article) => (
          <article
            key={article.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                  {article.topicLabel}
                </span>
                <span className="text-slate-500">{article.readTimeMinutes} min read</span>
              </div>
              <h2 className="mt-3 text-lg font-bold leading-snug text-slate-900">
                <Link href={`/articles/${article.slug}`} className="focus-ring rounded hover:text-indigo-600">
                  {article.title}
                </Link>
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{article.excerpt}</p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
              <span>{formatDate(article.publishedDate)}</span>
              <Link
                href={`/articles/${article.slug}`}
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Read guide →
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
