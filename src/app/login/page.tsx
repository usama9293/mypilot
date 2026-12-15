import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSafeRedirectPath } from "@/lib/validations/auth";

export const metadata: Metadata = {
  title: "Sign in — MyPilot",
  description: "Sign in to your MyPilot workspace.",
};

type LoginSearchParams = Promise<{
  error?: string | string[];
  next?: string | string[];
  verified?: string | string[];
}>;

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function LoginFormWithParams({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const params = await searchParams;
  const errorCode = firstParam(params.error);
  const nextRaw = firstParam(params.next);
  const verified = firstParam(params.verified);

  const bannerError =
    errorCode === "verification_failed"
      ? "We couldn't verify your email link. It may have expired or already been used. Please sign in or create your account again."
      : undefined;

  const bannerInfo =
    verified === "1"
      ? "Your email has been verified. You can now sign in to MyPilot."
      : undefined;

  const nextPath = nextRaw ? getSafeRedirectPath(nextRaw, "/today") : undefined;

  return (
    <LoginForm
      nextPath={nextPath}
      bannerError={bannerError}
      bannerInfo={bannerInfo}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to continue to your MyPilot workspace."
    >
      <Suspense fallback={<LoginForm />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
