import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-bold uppercase tracking-wider text-indigo-600">404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
        Page not found
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        This job notification may have closed or moved. Browse active opportunities or original
        career guides below.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/jobs"
          className="focus-ring rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Browse Latest Jobs
        </Link>
        <Link
          href="/"
          className="focus-ring rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}
