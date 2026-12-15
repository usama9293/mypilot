import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { HabitsWorkspace } from "@/components/habits/habits-workspace";
import { AppHeader } from "@/components/layout/app-header";
import {
  computeHabitAnalytics,
  type HabitAnalytics,
  type HabitLogLite,
} from "@/lib/habits/analytics";
import {
  DEFAULT_WEEK_STARTS_ON,
  getHabitDateContext,
} from "@/lib/validations/habits";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Habits — MyPilot",
  description: "Manage your daily and weekly habits in MyPilot.",
};

async function HabitsContent() {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/habits");
  }

  const [{ data: profile }, { data: habits, error: habitsError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("timezone, week_starts_on")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("habits")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
    ]);

  const weekStartsOn =
    typeof profile?.week_starts_on === "number"
      ? profile.week_starts_on
      : DEFAULT_WEEK_STARTS_ON;

  const dateContext = getHabitDateContext(profile?.timezone, weekStartsOn);

  const { data: allLogs, error: logsError } = await supabase
    .from("habit_logs")
    .select("id, habit_id, log_date, count")
    .lte("log_date", dateContext.weekEndIso);

  const logsByHabit = new Map<string, HabitLogLite[]>();
  for (const log of allLogs ?? []) {
    const existing = logsByHabit.get(log.habit_id);
    if (existing) {
      existing.push(log);
    } else {
      logsByHabit.set(log.habit_id, [log]);
    }
  }

  const analyticsByHabit: Record<string, HabitAnalytics> = {};
  for (const habit of habits ?? []) {
    analyticsByHabit[habit.id] = computeHabitAnalytics(
      habit,
      logsByHabit.get(habit.id) ?? [],
      dateContext,
      weekStartsOn
    );
  }

  const loadError = habitsError
    ? "Unable to load your habits right now. Please refresh and try again."
    : logsError
      ? "Unable to load your check-in progress right now. Please refresh and try again."
      : undefined;

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <AppHeader activePage="habits" userEmail={user.email} />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-10 sm:px-6">
        <HabitsWorkspace
          habits={habits ?? []}
          analyticsByHabit={analyticsByHabit}
          dateContext={dateContext}
          loadError={loadError}
        />
      </main>
    </div>
  );
}

function HabitsFallback() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-zinc-950">
      <div className="flex items-center gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
        Loading your habits…
      </div>
    </div>
  );
}

export default function HabitsPage() {
  return (
    <Suspense fallback={<HabitsFallback />}>
      <HabitsContent />
    </Suspense>
  );
}
