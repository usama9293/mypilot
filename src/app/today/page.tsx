import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Today — MyPilot",
  description: "Your MyPilot Today workspace.",
};

type TodaySearchParams = Promise<{
  verified?: string | string[];
}>;

const DEFAULT_TIMEZONE = "Asia/Karachi";
const DEFAULT_CURRENCY = "PKR";

function isVerifiedParam(value: string | string[] | undefined): boolean {
  return (Array.isArray(value) ? value[0] : value) === "1";
}

async function TodayContent({
  searchParams,
}: {
  searchParams: TodaySearchParams;
}) {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const [{ data: profile, error: profileError }, params] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, timezone, default_currency")
      .eq("id", user.id)
      .maybeSingle(),
    searchParams,
  ]);

  const justVerified = isVerifiedParam(params.verified);

  const fallbackDisplayName =
    (typeof user.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === "string" &&
      user.user_metadata.name.trim()) ||
    user.email?.split("@")[0] ||
    "Pilot";

  const displayName = profile?.display_name?.trim() || fallbackDisplayName;
  const timezone = profile?.timezone?.trim() || DEFAULT_TIMEZONE;
  const defaultCurrency =
    profile?.default_currency?.trim() || DEFAULT_CURRENCY;
  const hasProfileRecord = Boolean(profile) && !profileError;

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <AppHeader activePage="today" userEmail={user.email} />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        {justVerified ? (
          <div
            role="status"
            className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-5 py-3.5 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            Your email has been verified. Welcome to MyPilot.
          </div>
        ) : null}

        <section className="rounded-2xl border border-zinc-200/90 bg-white p-8 shadow-xs dark:border-zinc-800/90 dark:bg-zinc-900/70 sm:p-10">
          <p className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Today
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
            Welcome, {displayName}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            You&apos;re signed in to your MyPilot personal AI operating system.
            This protected workspace is ready for upcoming modules.
          </p>

          <dl className="mt-8 grid gap-4 border-t border-zinc-200/80 pt-6 dark:border-zinc-800/80 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
              <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Display name
              </dt>
              <dd className="mt-1 text-sm font-medium text-zinc-950 dark:text-zinc-100">
                {displayName}
              </dd>
            </div>

            <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
              <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Timezone
              </dt>
              <dd className="mt-1 text-sm font-medium text-zinc-950 dark:text-zinc-100">
                {timezone}
              </dd>
            </div>

            <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
              <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Default currency
              </dt>
              <dd className="mt-1 text-sm font-medium text-zinc-950 dark:text-zinc-100">
                {defaultCurrency}
              </dd>
            </div>
          </dl>

          {!hasProfileRecord ? (
            <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
              Showing fallback account defaults because a profile record was
              not found yet.
            </p>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function TodayFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-zinc-950">
      <div className="flex items-center gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
        Loading your workspace…
      </div>
    </div>
  );
}

export default function TodayPage({
  searchParams,
}: {
  searchParams: TodaySearchParams;
}) {
  return (
    <Suspense fallback={<TodayFallback />}>
      <TodayContent searchParams={searchParams} />
    </Suspense>
  );
}
