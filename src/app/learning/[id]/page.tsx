import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/layout/app-header";
import { LearningDetailWorkspace } from "@/components/learning/learning-detail-workspace";
import {
  LearningFeedbackBanner,
  LearningLoadingSkeleton,
} from "@/components/learning/learning-states";
import { getLearningTodayIso } from "@/lib/learning/progress";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Learning Item — MyPilot",
  description: "View learning progress and study sessions in MyPilot.",
};

const uuidSchema = z.uuid();

type LearningDetailPageProps = {
  params: Promise<{ id: string }>;
};

async function LearningDetailContent({
  params,
}: LearningDetailPageProps) {
  await io();
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect(`/login?next=${encodeURIComponent(`/learning/${id}`)}`);
  }

  const validId = uuidSchema.safeParse(id).success;

  if (!validId) {
    return (
      <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
        <AppHeader activePage="learning" userEmail={user.email} />
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-10 sm:px-6">
          <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Learning item not found
            </h1>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              This learning item does not exist or you do not have permission to
              view it.
            </p>
            <div className="mt-5">
              <Link
                href="/learning"
                className="inline-flex items-center justify-center rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Back to Learning
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const [
    { data: profile },
    { data: item, error: itemError },
    { data: sessions, error: sessionsError },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("learning_items")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("learning_sessions")
      .select("*")
      .eq("learning_item_id", id)
      .eq("user_id", user.id)
      .order("session_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  if (itemError) {
    return (
      <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
        <AppHeader activePage="learning" userEmail={user.email} />
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-10 sm:px-6">
          <Link
            href="/learning"
            className="text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            ← Back to Learning
          </Link>
          <LearningFeedbackBanner
            type="error"
            message="Unable to load this learning item right now. Please refresh and try again."
          />
        </main>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
        <AppHeader activePage="learning" userEmail={user.email} />
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-10 sm:px-6">
          <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Learning item not found
            </h1>
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
              This learning item does not exist or you do not have permission to
              view it.
            </p>
            <div className="mt-5">
              <Link
                href="/learning"
                className="inline-flex items-center justify-center rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Back to Learning
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const todayIso = getLearningTodayIso(profile?.timezone);

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <AppHeader activePage="learning" userEmail={user.email} />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-10 sm:px-6">
        <LearningDetailWorkspace
          item={item}
          sessions={sessions ?? []}
          todayIso={todayIso}
          sessionsLoadError={
            sessionsError
              ? "Unable to load study sessions right now. Please refresh and try again."
              : undefined
          }
        />
      </main>
    </div>
  );
}

function LearningDetailFallback() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <div className="h-16 border-b border-zinc-200/80 bg-white/80 dark:border-zinc-800/80 dark:bg-zinc-950/80" />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-10 sm:px-6">
        <LearningLoadingSkeleton variant="detail" />
      </main>
    </div>
  );
}

export default function LearningDetailPage({
  params,
}: LearningDetailPageProps) {
  return (
    <Suspense fallback={<LearningDetailFallback />}>
      <LearningDetailContent params={params} />
    </Suspense>
  );
}
