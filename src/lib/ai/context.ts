import "server-only";
import {
  buildDashboardBriefing,
  type DashboardBriefing,
} from "@/lib/dashboard/briefing";
import { getDashboardDateContext } from "@/lib/dashboard/date-context";
import type { createClient } from "@/utils/supabase/server";

export type ServerSupabaseClient = ReturnType<typeof createClient>;

export type LoadWorkspaceBriefingInput = {
  supabase: ServerSupabaseClient;
  userId: string;
  fallbackDisplayName?: string | null;
  now?: Date;
};

const MAX_CONTEXT_TASKS_PER_QUERY = 50;
const MAX_CONTEXT_HABITS = 50;
const MAX_CONTEXT_LEARNING_ITEMS = 4;
const MAX_CONTEXT_WEEKLY_LOGS = 500;

export function getCompletedTodayQueryFloorIso(todayIso: string): string {
  const [year, month, day] = todayIso.split("-").map(Number);
  // Subtract 1 day from local today UTC midnight to safely cover all timezone offsets (-12..+14).
  const floorUtc = new Date(Date.UTC(year, month - 1, day - 1));
  return floorUtc.toISOString();
}

export function getCompletedTodayQueryCeilingIso(todayIso: string): string {
  const [year, month, day] = todayIso.split("-").map(Number);
  // Add 2 days from local today UTC midnight so even UTC-12 end-of-day (today+1 12:00Z) is safely included,
  // while future-dated rows cannot crowd out today's completions under LIMIT.
  const ceilingUtc = new Date(Date.UTC(year, month - 1, day + 2));
  return ceilingUtc.toISOString();
}

export function unwrapSettledQuery<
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

/**
 * Loads bounded, RLS-scoped workspace context across Tasks, Habits, Finance,
 * and Learning for the server-verified authenticated user, returning a
 * DashboardBriefing ready for buildAssistantSystemPrompt().
 */
export async function loadUserWorkspaceBriefing({
  supabase,
  userId,
  fallbackDisplayName,
  now,
}: LoadWorkspaceBriefingInput): Promise<DashboardBriefing> {
  const [profileSettled] = await Promise.allSettled([
    supabase
      .from("profiles")
      .select("display_name, timezone, default_currency, week_starts_on")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  const profileResult = unwrapSettledQuery(profileSettled);
  const profile = profileResult.data;
  const displayName =
    profile?.display_name?.trim() || fallbackDisplayName?.trim() || "Pilot";

  const dateContext = getDashboardDateContext({
    timezone: profile?.timezone,
    weekStartsOn: profile?.week_starts_on,
    now,
  });

  const completedTodayFloorIso = getCompletedTodayQueryFloorIso(
    dateContext.todayIso
  );
  const completedTodayCeilingIso = getCompletedTodayQueryCeilingIso(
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
      .eq("user_id", userId)
      .in("status", ["todo", "in_progress"])
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: true })
      .order("sort_order", { ascending: true })
      .limit(MAX_CONTEXT_TASKS_PER_QUERY),
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, completed_at, sort_order")
      .eq("user_id", userId)
      .eq("status", "done")
      .gte("completed_at", completedTodayFloorIso)
      .lt("completed_at", completedTodayCeilingIso)
      .order("completed_at", { ascending: false })
      .limit(MAX_CONTEXT_TASKS_PER_QUERY),
    supabase
      .from("habits")
      .select(
        "id, name, frequency, target_count, days_of_week, color, archived_at, sort_order"
      )
      .eq("user_id", userId)
      .is("archived_at", null)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(MAX_CONTEXT_HABITS),
    supabase
      .from("habit_logs")
      .select("habit_id, log_date, count")
      .eq("user_id", userId)
      .gte("log_date", dateContext.weekStartIso)
      .lte("log_date", dateContext.weekEndIso)
      .limit(MAX_CONTEXT_WEEKLY_LOGS),
    supabase.rpc("get_finance_monthly_currency_totals", {
      p_month_start: dateContext.monthStartIso,
      p_month_end: dateContext.monthEndIso,
    }),
    supabase
      .from("finance_recurring_occurrences")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "pending"),
    supabase
      .from("learning_items")
      .select(
        "id, title, item_type, status, unit_label, total_units, completed_units, target_date, sort_order",
        { count: "exact" }
      )
      .eq("user_id", userId)
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .order("sort_order", { ascending: true })
      .limit(MAX_CONTEXT_LEARNING_ITEMS),
    supabase
      .from("learning_sessions")
      .select("session_date, minutes, units_completed")
      .eq("user_id", userId)
      .gte("session_date", dateContext.weekStartIso)
      .lte("session_date", dateContext.weekEndIso)
      .limit(MAX_CONTEXT_WEEKLY_LOGS),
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
      ? "Unable to load tasks context."
      : undefined;

  const habitsError =
    habitsResult.failed || habitLogsResult.failed
      ? "Unable to load habits context."
      : undefined;

  const financeError = financeMonthlyResult.failed
    ? "Unable to load monthly finance context."
    : undefined;

  const learningError =
    learningItemsResult.failed || learningSessionsResult.failed
      ? "Unable to load learning context."
      : undefined;

  const pendingRecurringCount = pendingRecurringResult.failed
    ? null
    : pendingRecurringResult.count;

  return buildDashboardBriefing({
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
}
