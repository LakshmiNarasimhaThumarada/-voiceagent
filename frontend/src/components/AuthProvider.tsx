"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: "guest" | "seeker" | "admin";
}

interface AuthContextValue {
  user: AuthUser | null;
  status: "loading" | "authenticated" | "guest";
  refreshAuth: () => Promise<AuthUser | null>;
  clearAuth: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  status: "loading",
  refreshAuth: async () => null,
  clearAuth: () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<"loading" | "authenticated" | "guest">("loading");

  const refreshAuth = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, { credentials: "include" });
      if (!res.ok) {
        setUser(null);
        setStatus("guest");
        return null;
      }
      const data = (await res.json()) as AuthUser;
      setUser(data);
      setStatus("authenticated");
      return data;
    } catch {
      setUser(null);
      setStatus("guest");
      return null;
    }
  }, []);

  const clearAuth = useCallback(() => {
    setUser(null);
    setStatus("guest");
  }, []);

  // Single shared auth fetch on app mount (instead of 3-4 duplicate calls per page!).
  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  return (
    <AuthContext.Provider value={{ user, status, refreshAuth, clearAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
