import type { Metadata } from "next";
import { SeekerDashboardClient } from "@/components/SeekerDashboardClient";

export const metadata: Metadata = {
  title: "Job Seeker Dashboard",
  description: "Manage saved jobs, profile preferences, and application history.",
};

export default function DashboardPage() {
  return <SeekerDashboardClient />;
}
