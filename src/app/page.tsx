import { io } from "next/cache";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/utils/supabase/server";

function GuestActions() {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
      <Link
        href="/login"
        className="inline-flex items-center justify-center rounded-xl bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
      >
        Sign in
      </Link>
      <Link
        href="/signup"
        className="inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-5 py-2.5 text-sm font-medium text-zinc-900 shadow-2xs transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-700 dark:hover:bg-zinc-800"
      >
        Create account
      </Link>
    </div>
  );
}

async function HomeActions() {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data } = await supabase.auth.getClaims();

  if (data?.claims?.sub) {
    return (
      <div className="mt-4 flex items-center justify-center">
        <Link
          href="/today"
          className="inline-flex items-center justify-center rounded-xl bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          Open Today
        </Link>
      </div>
    );
  }

  return <GuestActions />;
}

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-zinc-50 px-6 text-center font-sans dark:bg-zinc-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(24,24,27,0.06),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]"
      />
      <div className="relative z-10 flex max-w-md flex-col items-center gap-3">
        <span className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-950 text-sm font-semibold text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950">
          M
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          MyPilot
        </h1>
        <p className="text-base text-zinc-600 dark:text-zinc-400">
          Personal AI Operating System
        </p>
        <Suspense fallback={<GuestActions />}>
          <HomeActions />
        </Suspense>
      </div>
    </main>
  );
}
