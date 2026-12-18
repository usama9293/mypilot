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
      <div className="app-shell font-sans">
        <AppHeader activePage="learning" userEmail={user.email} />
        <main className="app-main flex flex-col">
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
      <div className="app-shell font-sans">
        <AppHeader activePage="learning" userEmail={user.email} />
        <main className="app-main flex flex-col gap-4">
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
      <div className="app-shell font-sans">
        <AppHeader activePage="learning" userEmail={user.email} />
        <main className="app-main flex flex-col">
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
    <div className="app-shell font-sans">
      <AppHeader activePage="learning" userEmail={user.email} />

      <main className="app-main flex flex-col">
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
    <div className="app-shell font-sans">
      <div className="fin-topnav h-16" />
      <main className="app-main flex flex-col">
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
