"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export function AdminLoginForm() {
  const router = useRouter();
  const { refreshAuth } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError("Invalid administrator email or password.");
        return;
      }
      const user = (await res.json()) as { role?: string };
      if (user.role !== "admin") {
        // Immediately revoke non-admin session on the admin login route.
        await fetch(`${API_BASE}/auth/logout`, {
          method: "POST",
          credentials: "include",
        });
        setError("This account does not have administrator privileges.");
        return;
      }
      await refreshAuth();
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Could not reach the authentication server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-amber-200 bg-white p-7 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
        Restricted Portal
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
        Administrator Sign In
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Authorized administrators only. Job seekers should use the regular sign-in page.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
            Admin Email
          </label>
          <input
            id="admin-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
            Admin Password
          </label>
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="focus-ring w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
        >
          {loading ? "Verifying..." : "Sign in to Admin Console"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-500">
        Not an admin?{" "}
        <Link href="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
          Go to Job Seeker Sign In
        </Link>
      </p>
    </div>
  );
}
