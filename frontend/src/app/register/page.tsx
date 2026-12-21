import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Register as a VoicePilot job seeker to save jobs and personalize voice searches.",
};

export default function RegisterPage() {
  return (
    <div className="px-4 py-16 sm:px-6">
      <AuthForm mode="register" />
    </div>
  );
}
