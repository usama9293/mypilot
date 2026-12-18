import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { LearningLoadingSkeleton } from "@/components/learning/learning-states";
import { LearningWorkspace } from "@/components/learning/learning-workspace";
import { getLearningTodayIso } from "@/lib/learning/progress";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Learning — MyPilot",
  description:
    "Track courses, books, skills, and study sessions in MyPilot.",
};

async function LearningContent() {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/learning");
  }

  const [
    { data: profile },
    { data: items, error: itemsError },
    { data: sessionDurations, error: sessionsError },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("learning_items")
      .select("*")
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("learning_sessions")
      .select("minutes")
      .eq("user_id", user.id),
  ]);

  const todayIso = getLearningTodayIso(profile?.timezone);
  const totalStudyMinutes = (sessionDurations ?? []).reduce(
    (sum, row) => sum + (Number.isFinite(row.minutes) ? row.minutes : 0),
    0
  );

  return (
    <div className="app-shell font-sans">
      <AppHeader activePage="learning" userEmail={user.email} />

      <main className="app-main flex flex-col">
        <LearningWorkspace
          items={items ?? []}
          totalStudyMinutes={totalStudyMinutes}
          todayIso={todayIso}
          loadError={
            itemsError
              ? "Unable to load your learning items right now. Please refresh and try again."
              : undefined
          }
          sessionsLoadError={
            sessionsError
              ? "Unable to load study time summary right now."
              : undefined
          }
        />
      </main>
    </div>
  );
}

function LearningFallback() {
  return (
    <div className="app-shell font-sans">
      <div className="fin-topnav h-16" />
      <main className="app-main flex flex-col">
        <LearningLoadingSkeleton variant="list" />
      </main>
    </div>
  );
}

export default function LearningPage() {
  return (
    <Suspense fallback={<LearningFallback />}>
      <LearningContent />
    </Suspense>
  );
}
