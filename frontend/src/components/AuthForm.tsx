"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useAuth } from "@/components/AuthProvider";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

interface AuthFormProps {
  mode: "login" | "register";
}

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

function AuthFormInner({ mode }: AuthFormProps) {
  const isLogin = mode === "login";
  const router = useRouter();
  const { refreshAuth } = useAuth();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = isLogin ? "/auth/login" : "/auth/register";
      const body = isLogin ? { email, password } : { full_name: fullName, email, password };
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { detail?: string };
        setError(data.detail ?? `Authentication failed (${res.status}).`);
        return;
      }
      await refreshAuth();
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Could not reach the authentication server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
        {isLogin ? "Welcome back" : "Create account"}
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
        {isLogin ? "Sign in to VoicePilot" : "Join as a Job Seeker"}
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        {isLogin
          ? "Sign in to view full job details, eligibility, apply links, and saved jobs."
          : "Create a free account to unlock full job details, save roles, and personalize voice search."}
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
        {!isLogin && (
          <div>
            <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700">
              Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
            Email Address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={8}
            autoComplete={isLogin ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="focus-ring mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="focus-ring w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading ? "Please wait..." : isLogin ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-600">
        {isLogin ? (
          <>
            New here?{" "}
            <Link
              href={
                nextPath !== "/dashboard"
                  ? `/register?next=${encodeURIComponent(nextPath)}`
                  : "/register"
              }
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Create a free account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link
              href={
                nextPath !== "/dashboard"
                  ? `/login?next=${encodeURIComponent(nextPath)}`
                  : "/login"
              }
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Sign in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

export function AuthForm({ mode }: AuthFormProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-sm text-slate-500">
          Loading...
        </div>
      }
    >
      <AuthFormInner mode={mode} />
    </Suspense>
  );
}
