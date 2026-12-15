import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create account — MyPilot",
  description: "Create your MyPilot personal AI operating system account.",
};

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Start setting up your personal AI operating system."
    >
      <SignupForm />
    </AuthShell>
  );
}
