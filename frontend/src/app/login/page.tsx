import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to access your VoicePilot job seeker dashboard and saved jobs.",
};

export default function LoginPage() {
  return (
    <div className="px-4 py-16 sm:px-6">
      <AuthForm mode="login" />
    </div>
  );
}
