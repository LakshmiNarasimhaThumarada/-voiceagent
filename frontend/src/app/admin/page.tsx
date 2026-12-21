import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const metadata: Metadata = {
  title: "Admin Dashboard",
  description: "Manage job notifications, content CMS, pending voice confirmations, and audit logs.",
};

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">Loading admin console...</div>}>
      <AdminDashboardClient />
    </Suspense>
  );
}
