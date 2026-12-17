import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DashboardFinanceSection } from "@/components/dashboard/dashboard-finance-section";
import { DashboardGreeting } from "@/components/dashboard/dashboard-greeting";
import { DashboardHabitsSection } from "@/components/dashboard/dashboard-habits-section";
import { DashboardLearningSection } from "@/components/dashboard/dashboard-learning-section";
import { DashboardStatCards } from "@/components/dashboard/dashboard-stat-cards";
import { DashboardTasksSection } from "@/components/dashboard/dashboard-tasks-section";
import { AppHeader } from "@/components/layout/app-header";
import { buildDashboardBriefing } from "@/lib/dashboard/briefing";
import { getDashboardDateContext } from "@/lib/dashboard/date-context";
import { formatMonthLabel } from "@/lib/finance/reporting";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Today — MyPilot",
  description:
    "Your daily briefing across tasks, habits, finance, and learning in MyPilot.",
};

type TodaySearchParams = Promise<{
  verified?: string | string[];
}>;

function isVerifiedParam(value: string | string[] | undefined): boolean {
  return (Array.isArray(value) ? value[0] : value) === "1";
}

function getCompletedTodayQueryFloorIso(todayIso: string): string {
  const [year, month, day] = todayIso.split("-").map(Number);
  // Subtract 1 day from local today UTC midnight to safely cover all timezone offsets (-12..+14).
  const floorUtc = new Date(Date.UTC(year, month - 1, day - 1));
  return floorUtc.toISOString();
}

function unwrapSettledQuery<
  R extends { data: unknown; count?: number | null; error: unknown },
>(
  settled: PromiseSettledResult<R>
): { data: R["data"] | null; count: number | null; failed: boolean } {
  if (settled.status === "rejected") {
    return { data: null, count: null, failed: true };
  }
  return {
    data: settled.value.data,
    count:
      typeof settled.value.count === "number" ? settled.value.count : null,
    failed: Boolean(settled.value.error),
  };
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

  const [profileSettled, params] = await Promise.all([
    Promise.allSettled([
      supabase
        .from("profiles")
        .select("display_name, timezone, default_currency, week_starts_on")
        .eq("id", user.id)
        .maybeSingle(),
    ]).then(([first]) => first),
    searchParams,
  ]);

  const profileResult = unwrapSettledQuery(profileSettled);
  const profile = profileResult.data;
  const justVerified = isVerifiedParam(params.verified);

  const fallbackDisplayName =
    (typeof user.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === "string" &&
      user.user_metadata.name.trim()) ||
    user.email?.split("@")[0] ||
    "Pilot";

  const displayName = profile?.display_name?.trim() || fallbackDisplayName;
  const hasProfileRecord = Boolean(profile) && !profileResult.failed;

  const dateContext = getDashboardDateContext({
    timezone: profile?.timezone,
    weekStartsOn: profile?.week_starts_on,
  });

  const completedTodayFloorIso = getCompletedTodayQueryFloorIso(
    dateContext.todayIso
  );

  const [
    openTasksSettled,
    completedTasksSettled,
    habitsSettled,
    habitLogsSettled,
    financeMonthlySettled,
    pendingRecurringSettled,
    learningItemsSettled,
    learningSessionsSettled,
  ] = await Promise.allSettled([
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, completed_at, sort_order")
      .eq("user_id", user.id)
      .in("status", ["todo", "in_progress"])
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: true })
      .order("sort_order", { ascending: true }),
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, completed_at, sort_order")
      .eq("user_id", user.id)
      .eq("status", "done")
      .gte("completed_at", completedTodayFloorIso),
    supabase
      .from("habits")
      .select(
        "id, name, frequency, target_count, days_of_week, color, archived_at, sort_order"
      )
      .eq("user_id", user.id)
      .is("archived_at", null)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("habit_logs")
      .select("habit_id, log_date, count")
      .eq("user_id", user.id)
      .gte("log_date", dateContext.weekStartIso)
      .lte("log_date", dateContext.weekEndIso),
    supabase.rpc("get_finance_monthly_currency_totals", {
      p_month_start: dateContext.monthStartIso,
      p_month_end: dateContext.monthEndIso,
    }),
    supabase
      .from("finance_recurring_occurrences")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending"),
    supabase
      .from("learning_items")
      .select(
        "id, title, item_type, status, unit_label, total_units, completed_units, target_date, sort_order",
        { count: "exact" }
      )
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .order("sort_order", { ascending: true })
      .limit(4),
    supabase
      .from("learning_sessions")
      .select("session_date, minutes, units_completed")
      .eq("user_id", user.id)
      .gte("session_date", dateContext.weekStartIso)
      .lte("session_date", dateContext.weekEndIso),
  ]);

  const openTasksResult = unwrapSettledQuery(openTasksSettled);
  const completedTasksResult = unwrapSettledQuery(completedTasksSettled);
  const habitsResult = unwrapSettledQuery(habitsSettled);
  const habitLogsResult = unwrapSettledQuery(habitLogsSettled);
  const financeMonthlyResult = unwrapSettledQuery(financeMonthlySettled);
  const pendingRecurringResult = unwrapSettledQuery(pendingRecurringSettled);
  const learningItemsResult = unwrapSettledQuery(learningItemsSettled);
  const learningSessionsResult = unwrapSettledQuery(learningSessionsSettled);

  const tasksError =
    openTasksResult.failed || completedTasksResult.failed
      ? "Unable to load your tasks right now. Please refresh and try again."
      : undefined;

  const habitsError =
    habitsResult.failed || habitLogsResult.failed
      ? "Unable to load your habits right now. Please refresh and try again."
      : undefined;

  const financeError = financeMonthlyResult.failed
    ? "Unable to load your monthly finance summary right now. Please refresh and try again."
    : undefined;

  const learningError =
    learningItemsResult.failed || learningSessionsResult.failed
      ? "Unable to load your learning progress right now. Please refresh and try again."
      : undefined;

  const pendingRecurringCount = pendingRecurringResult.failed
    ? null
    : pendingRecurringResult.count;

  const briefing = buildDashboardBriefing({
    displayName,
    defaultCurrency: profile?.default_currency,
    dateContext,
    tasks: {
      rows: [
        ...(openTasksResult.data ?? []),
        ...(completedTasksResult.data ?? []),
      ],
      error: tasksError,
    },
    habits: {
      rows: habitsResult.data ?? [],
      weekLogs: habitLogsResult.data ?? [],
      error: habitsError,
    },
    finance: {
      monthlyCurrencyRows: financeMonthlyResult.data ?? [],
      pendingRecurringCount,
      error: financeError,
    },
    learning: {
      items: learningItemsResult.data ?? [],
      weekSessions: learningSessionsResult.data ?? [],
      totalActiveCount: learningItemsResult.count ?? null,
      error: learningError,
    },
  });

  const monthLabel = formatMonthLabel(dateContext.currentMonthIso);

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <AppHeader activePage="today" userEmail={user.email} />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        {justVerified ? (
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-5 py-3.5 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            Your email has been verified. Welcome to MyPilot.
          </div>
        ) : null}

        <DashboardGreeting
          greeting={briefing.greeting}
          dateContext={briefing.dateContext}
        />

        {!hasProfileRecord ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Showing fallback account defaults ({briefing.dateContext.timezone},{" "}
            {briefing.defaultCurrency}) because a profile record was not found
            yet.
          </p>
        ) : null}

        <DashboardStatCards
          tasks={briefing.tasks}
          habits={briefing.habits}
          finance={briefing.finance}
          learning={briefing.learning}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <DashboardTasksSection tasks={briefing.tasks} />
          <DashboardHabitsSection habits={briefing.habits} />
          <DashboardFinanceSection
            finance={briefing.finance}
            monthLabel={monthLabel}
          />
          <DashboardLearningSection learning={briefing.learning} />
        </div>
      </main>
    </div>
  );
}

function TodayFallback() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 font-sans dark:bg-zinc-950">
      <div className="h-16 border-b border-zinc-200/80 bg-white/80 dark:border-zinc-800/80 dark:bg-zinc-950/80" />
      <main
        role="status"
        aria-label="Loading daily briefing"
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-10 animate-pulse sm:px-6"
      >
        <div className="space-y-2">
          <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-8 w-64 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-80 max-w-full rounded bg-zinc-100 dark:bg-zinc-800/70" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-28 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-64 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      </main>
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
