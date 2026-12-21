"use client";

import Link from "next/link";
import { useState } from "react";

interface AuthFormProps {
  mode: "login" | "register";
}

export function AuthForm({ mode }: AuthFormProps) {
  const isLogin = mode === "login";
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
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
          ? "Access your saved jobs, preferences, and voice session history."
          : "Save opportunities, set salary & location preferences, and track applications."}
      </p>

      {submitted ? (
        <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          <p className="font-semibold">Phase 2 UI preview</p>
          <p className="mt-1 text-xs">
            Real Argon2 + HttpOnly cookie authentication connects in Phase 4 (
            <code>POST /api/v1/auth/{isLogin ? "login" : "register"}</code>).
          </p>
          <div className="mt-3 flex gap-2">
            <Link
              href="/dashboard"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Preview Seeker Dashboard
            </Link>
            <Link
              href="/admin"
              className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Preview Admin Console
            </Link>
          </div>
        </div>
      ) : (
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
            className="focus-ring w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            {isLogin ? "Sign in" : "Create account"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-xs text-slate-600">
        {isLogin ? (
          <>
            New here?{" "}
            <Link href="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Create a free account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Sign in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
