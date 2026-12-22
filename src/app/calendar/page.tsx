import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { AppHeader } from "@/components/layout/app-header";
import {
  getDashboardDateContext,
  getVisibleCalendarRange,
  parseCalendarView,
  resolveAnchorDateIso,
} from "@/lib/calendar/dates";
import { buildCalendarSchedule } from "@/lib/calendar/schedule";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Calendar & Planner — MyPilot",
  description:
    "View task deadlines, learning milestones, and scheduled habits in monthly and weekly calendar views.",
};

type CalendarSearchParams = Promise<{
  view?: string | string[];
  date?: string | string[];
}>;

function unwrapSettledQuery<R extends { data: unknown; error: unknown }>(
  settled: PromiseSettledResult<R>
): { data: R["data"] | null; failed: boolean } {
  if (settled.status === "rejected") {
    return { data: null, failed: true };
  }
  return {
    data: settled.value.data,
    failed: Boolean(settled.value.error),
  };
}

async function CalendarContent({
  searchParams,
}: {
  searchParams: CalendarSearchParams;
}) {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/calendar");
  }

  const [profileSettled, params] = await Promise.all([
    Promise.allSettled([
      supabase
        .from("profiles")
        .select("timezone, week_starts_on")
        .eq("id", user.id)
        .maybeSingle(),
    ]).then(([first]) => first),
    searchParams,
  ]);

  const profileResult = unwrapSettledQuery(profileSettled);
  const profile = profileResult.data;

  const dateContext = getDashboardDateContext({
    timezone: profile?.timezone,
    weekStartsOn: profile?.week_starts_on,
  });

  const view = parseCalendarView(params.view);
  const anchorDateIso = resolveAnchorDateIso(params.date, dateContext.todayIso);

  const visibleRange = getVisibleCalendarRange({
    view,
    anchorDateIso,
    weekStartsOn: dateContext.weekStartsOn,
  });

  const [
    tasksSettled,
    habitsSettled,
    habitLogsSettled,
    learningItemsSettled,
    timeBlocksSettled,
  ] = await Promise.allSettled([
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, sort_order")
      .eq("user_id", user.id)
      .neq("status", "archived")
      .gte("due_date", visibleRange.startIso)
      .lte("due_date", visibleRange.endIso)
      .order("due_date", { ascending: true })
      .order("priority", { ascending: true })
      .order("sort_order", { ascending: true }),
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
      .gte("log_date", visibleRange.startIso)
      .lte("log_date", visibleRange.endIso),
    supabase
      .from("learning_items")
      .select(
        "id, title, item_type, status, unit_label, total_units, completed_units, target_date, sort_order"
      )
      .eq("user_id", user.id)
      .gte("target_date", visibleRange.startIso)
      .lte("target_date", visibleRange.endIso)
      .order("target_date", { ascending: true })
      .order("sort_order", { ascending: true }),
    supabase
      .from("planner_time_blocks")
      .select(
        "id, title, block_date, start_minutes, end_minutes, category, notes"
      )
      .eq("user_id", user.id)
      .gte("block_date", visibleRange.startIso)
      .lte("block_date", visibleRange.endIso)
      .order("block_date", { ascending: true })
      .order("start_minutes", { ascending: true })
      .order("end_minutes", { ascending: true }),
  ]);

  const tasksResult = unwrapSettledQuery(tasksSettled);
  const habitsResult = unwrapSettledQuery(habitsSettled);
  const habitLogsResult = unwrapSettledQuery(habitLogsSettled);
  const learningItemsResult = unwrapSettledQuery(learningItemsSettled);
  const timeBlocksResult = unwrapSettledQuery(timeBlocksSettled);

  const moduleErrors: string[] = [];
  if (timeBlocksResult.failed) {
    moduleErrors.push("Time blocks could not be loaded for this date range.");
  }
  if (tasksResult.failed) {
    moduleErrors.push("Tasks could not be loaded for this date range.");
  }
  if (habitsResult.failed || habitLogsResult.failed) {
    moduleErrors.push("Habits or check-in logs could not be loaded.");
  }
  if (learningItemsResult.failed) {
    moduleErrors.push("Learning deadlines could not be loaded.");
  }

  const schedule = buildCalendarSchedule({
    dates: visibleRange.dates,
    todayIso: dateContext.todayIso,
    currentMonthIso: visibleRange.monthIso,
    weekStartsOn: visibleRange.weekStartsOn,
    tasks: tasksResult.data ?? [],
    learningItems: learningItemsResult.data ?? [],
    habits: habitsResult.data ?? [],
    habitLogs: habitLogsResult.data ?? [],
    timeBlocks: timeBlocksResult.data ?? [],
  });

  return (
    <div className="app-shell font-sans">
      <AppHeader activePage="calendar" userEmail={user.email} />

      <main className="app-main flex flex-col">
        <CalendarWorkspace
          view={view}
          anchorDateIso={anchorDateIso}
          todayIso={dateContext.todayIso}
          timezone={dateContext.timezone}
          weekStartsOn={visibleRange.weekStartsOn}
          rangeStartIso={visibleRange.startIso}
          rangeEndIso={visibleRange.endIso}
          days={schedule.days}
          daysByIso={schedule.daysByIso}
          moduleErrors={moduleErrors}
        />
      </main>
    </div>
  );
}

function CalendarFallback() {
  return (
    <div className="app-shell font-sans">
      <div className="fin-topnav h-16" />
      <main
        role="status"
        aria-label="Loading calendar"
        className="app-main flex flex-col gap-8 animate-pulse"
      >
        <div className="space-y-2 border-b border-[#2a2f38] pb-6">
          <div className="h-3 w-20 rounded bg-[#1b1e24]" />
          <div className="h-9 w-64 rounded-lg bg-[#1b1e24]" />
          <div className="h-4 w-96 max-w-full rounded bg-[#1b1e24]/70" />
        </div>
        <div className="h-14 rounded-2xl border border-[#2a2f38] bg-[#14161b]" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="h-[520px] rounded-2xl border border-[#2a2f38] bg-[#14161b]" />
          <div className="h-[360px] rounded-2xl border border-[#2a2f38] bg-[#14161b]" />
        </div>
      </main>
    </div>
  );
}

export default function CalendarPage({
  searchParams,
}: {
  searchParams: CalendarSearchParams;
}) {
  return (
    <Suspense fallback={<CalendarFallback />}>
      <CalendarContent searchParams={searchParams} />
    </Suspense>
  );
}
