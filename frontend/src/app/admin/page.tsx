import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { AdminGuard } from "@/components/AdminGuard";

export const metadata: Metadata = {
  title: "Admin Dashboard",
  description: "Manage job notifications, content CMS, pending voice confirmations, and audit logs.",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-500">
            Loading admin console...
          </div>
        }
      >
        <AdminDashboardClient />
      </Suspense>
    </AdminGuard>
  );
}
