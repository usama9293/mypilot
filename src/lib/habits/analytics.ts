import {
  computeHabitProgress,
  type HabitDateContext,
  type HabitLogRow,
  type HabitProgress,
  type HabitRow,
  isHabitScheduledForWeekday,
} from "@/lib/validations/habits";

export type HabitLogLite = Pick<
  HabitLogRow,
  "id" | "habit_id" | "log_date" | "count"
>;

export type HeatmapDayCell = {
  date: string;
  label: string;
  weekday: number;
  count: number;
  target: number;
  scheduled: boolean;
  isBeforeCreation: boolean;
  isToday: boolean;
  completed: boolean;
  level: 0 | 1 | 2 | 3 | 4;
  tooltip: string;
};

export type HabitAnalytics = {
  progress: HabitProgress;
  currentStreak: number;
  bestStreak: number;
  streakUnit: "day" | "week";
  completionRate30d: number;
  completedUnits30d: number;
  scheduledUnits30d: number;
  heatmap30d: HeatmapDayCell[];
};

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function parseIsoUtc(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatUtcIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const d = parseIsoUtc(isoDate);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatUtcIsoDate(d);
}

export function getWeekdayFromIso(isoDate: string): number {
  return parseIsoUtc(isoDate).getUTCDay();
}

export function getWeekStartIso(isoDate: string, weekStartsOn: number): string {
  const normalizedStart =
    Number.isInteger(weekStartsOn) && weekStartsOn >= 0 && weekStartsOn <= 6
      ? weekStartsOn
      : 1;
  const weekday = getWeekdayFromIso(isoDate);
  const diff = (weekday - normalizedStart + 7) % 7;
  return addDaysIso(isoDate, -diff);
}

export function getLocalIsoDateFromTimestamp(
  timestamp: string,
  timezone: string,
  fallbackIso: string
): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return fallbackIso;
  }

  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(parsed);
  } catch {
    return fallbackIso;
  }
}

function computeDailyStreaks(
  startIso: string,
  todayIso: string,
  daysOfWeek: number[] | null,
  targetCount: number,
  logCountsByDate: Map<string, number>
): { currentStreak: number; bestStreak: number } {
  // Forward pass from creation date to today for best streak
  let bestStreak = 0;
  let running = 0;
  let cursor = startIso;

  while (cursor <= todayIso) {
    const weekday = getWeekdayFromIso(cursor);
    if (isHabitScheduledForWeekday(daysOfWeek, weekday)) {
      const count = logCountsByDate.get(cursor) ?? 0;
      if (count >= targetCount) {
        running += 1;
        if (running > bestStreak) {
          bestStreak = running;
        }
      } else if (cursor < todayIso) {
        running = 0;
      }
    }
    cursor = addDaysIso(cursor, 1);
  }

  // Backward pass from today to creation date for current streak
  let currentStreak = 0;
  let backCursor = todayIso;

  while (backCursor >= startIso) {
    const weekday = getWeekdayFromIso(backCursor);
    if (isHabitScheduledForWeekday(daysOfWeek, weekday)) {
      const count = logCountsByDate.get(backCursor) ?? 0;
      if (count >= targetCount) {
        currentStreak += 1;
      } else if (backCursor === todayIso) {
        // Do not prematurely reset an incomplete current day
      } else {
        break;
      }
    }
    backCursor = addDaysIso(backCursor, -1);
  }

  if (currentStreak > bestStreak) {
    bestStreak = currentStreak;
  }

  return { currentStreak, bestStreak };
}

function computeWeeklyStreaks(
  createdIso: string,
  todayIso: string,
  weekStartsOn: number,
  targetCount: number,
  logCountsByDate: Map<string, number>
): { currentStreak: number; bestStreak: number } {
  const startWeekIso = getWeekStartIso(createdIso, weekStartsOn);
  const currentWeekIso = getWeekStartIso(todayIso, weekStartsOn);

  const weekTotals = new Map<string, number>();
  for (const [logDate, count] of logCountsByDate.entries()) {
    if (logDate < startWeekIso || logDate > addDaysIso(currentWeekIso, 6)) {
      continue;
    }
    const wk = getWeekStartIso(logDate, weekStartsOn);
    weekTotals.set(wk, (weekTotals.get(wk) ?? 0) + count);
  }

  // Forward pass for best streak
  let bestStreak = 0;
  let running = 0;
  let weekCursor = startWeekIso;

  while (weekCursor <= currentWeekIso) {
    const total = weekTotals.get(weekCursor) ?? 0;
    if (total >= targetCount) {
      running += 1;
      if (running > bestStreak) {
        bestStreak = running;
      }
    } else if (weekCursor < currentWeekIso) {
      running = 0;
    }
    weekCursor = addDaysIso(weekCursor, 7);
  }

  // Backward pass for current streak
  let currentStreak = 0;
  let backWeek = currentWeekIso;

  while (backWeek >= startWeekIso) {
    const total = weekTotals.get(backWeek) ?? 0;
    if (total >= targetCount) {
      currentStreak += 1;
    } else if (backWeek === currentWeekIso) {
      // Do not prematurely reset an incomplete current week
    } else {
      break;
    }
    backWeek = addDaysIso(backWeek, -7);
  }

  if (currentStreak > bestStreak) {
    bestStreak = currentStreak;
  }

  return { currentStreak, bestStreak };
}

function computeHeatmapLevel(
  frequency: string,
  count: number,
  targetCount: number
): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) {
    return 0;
  }

  if (frequency === "weekly") {
    if (targetCount <= 1 || count >= targetCount) return 4;
    if (count >= 2) return 3;
    return 2;
  }

  const ratio = count / Math.max(1, targetCount);
  if (ratio >= 1) return 4;
  if (ratio >= 0.66) return 3;
  if (ratio >= 0.34) return 2;
  return 1;
}

export function computeHabitAnalytics(
  habit: Pick<
    HabitRow,
    "id" | "frequency" | "target_count" | "days_of_week" | "created_at"
  >,
  habitLogs: HabitLogLite[],
  dateContext: HabitDateContext,
  weekStartsOn: number = 1
): HabitAnalytics {
  const target = Math.max(1, habit.target_count);
  const logCountsByDate = new Map<string, number>();

  for (const log of habitLogs) {
    logCountsByDate.set(
      log.log_date,
      (logCountsByDate.get(log.log_date) ?? 0) + log.count
    );
  }

  const todayCount = logCountsByDate.get(dateContext.todayIso) ?? 0;
  let weekCount = 0;
  for (const [logDate, count] of logCountsByDate.entries()) {
    if (
      logDate >= dateContext.weekStartIso &&
      logDate <= dateContext.weekEndIso
    ) {
      weekCount += count;
    }
  }

  const progress = computeHabitProgress(habit, todayCount, weekCount);

  const rawCreatedIso = getLocalIsoDateFromTimestamp(
    habit.created_at,
    dateContext.timezone,
    dateContext.todayIso
  );
  const createdIso =
    rawCreatedIso > dateContext.todayIso ? dateContext.todayIso : rawCreatedIso;

  const isWeekly = habit.frequency === "weekly";
  const { currentStreak, bestStreak } = isWeekly
    ? computeWeeklyStreaks(
        createdIso,
        dateContext.todayIso,
        weekStartsOn,
        target,
        logCountsByDate
      )
    : computeDailyStreaks(
        createdIso,
        dateContext.todayIso,
        habit.days_of_week,
        target,
        logCountsByDate
      );

  const windowStartIso = addDaysIso(dateContext.todayIso, -29);
  const heatmap30d: HeatmapDayCell[] = [];
  let scheduledDaysInWindow = 0;
  let completedDaysInWindow = 0;

  for (let offset = 0; offset < 30; offset += 1) {
    const dayIso = addDaysIso(windowStartIso, offset);
    const weekday = getWeekdayFromIso(dayIso);
    const scheduled = isHabitScheduledForWeekday(habit.days_of_week, weekday);
    const isBeforeCreation = dayIso < createdIso;
    const isToday = dayIso === dateContext.todayIso;
    const count = logCountsByDate.get(dayIso) ?? 0;
    const completed = isWeekly ? count > 0 : count >= target;
    const level = computeHeatmapLevel(habit.frequency, count, target);
    const label = SHORT_DATE_FORMATTER.format(parseIsoUtc(dayIso));

    let statusText: string;
    if (!scheduled) {
      statusText =
        count > 0 ? `${count} logged (unscheduled day)` : "Unscheduled";
    } else if (isBeforeCreation && count === 0) {
      statusText = "Before habit created";
    } else if (isWeekly) {
      statusText =
        count > 0
          ? `${count} check-in${count === 1 ? "" : "s"}`
          : "No check-in";
    } else if (count >= target) {
      statusText = `${count}/${target} (Completed)`;
    } else if (count > 0) {
      statusText = `${count}/${target} (In progress)`;
    } else if (isToday) {
      statusText = `0/${target} (Today)`;
    } else {
      statusText = `0/${target} (Missed)`;
    }

    heatmap30d.push({
      date: dayIso,
      label,
      weekday,
      count,
      target,
      scheduled,
      isBeforeCreation,
      isToday,
      completed,
      level,
      tooltip: `${label} (${dayIso}) — ${statusText}`,
    });

    if (!isBeforeCreation && scheduled) {
      scheduledDaysInWindow += 1;
      if (completed) {
        completedDaysInWindow += 1;
      }
    }
  }

  let completedUnits30d = completedDaysInWindow;
  let scheduledUnits30d = scheduledDaysInWindow;

  if (isWeekly && (!habit.days_of_week || habit.days_of_week.length === 0)) {
    const firstActiveDate =
      createdIso > windowStartIso ? createdIso : windowStartIso;
    const firstWeekIso = getWeekStartIso(firstActiveDate, weekStartsOn);
    const lastWeekIso = getWeekStartIso(dateContext.todayIso, weekStartsOn);

    let activeWeeks = 0;
    let cappedWeeklyProgress = 0;
    let wk = firstWeekIso;

    while (wk <= lastWeekIso) {
      const wkEnd = addDaysIso(wk, 6);
      let wkTotal = 0;
      for (const [logDate, count] of logCountsByDate.entries()) {
        if (logDate >= wk && logDate <= wkEnd) {
          wkTotal += count;
        }
      }
      activeWeeks += 1;
      cappedWeeklyProgress += Math.min(wkTotal, target);
      wk = addDaysIso(wk, 7);
    }

    completedUnits30d = cappedWeeklyProgress;
    scheduledUnits30d = activeWeeks * target;
  }

  const completionRate30d =
    scheduledUnits30d > 0
      ? Math.min(100, Math.round((completedUnits30d / scheduledUnits30d) * 100))
      : 0;

  return {
    progress,
    currentStreak,
    bestStreak,
    streakUnit: isWeekly ? "week" : "day",
    completionRate30d,
    completedUnits30d,
    scheduledUnits30d,
    heatmap30d,
  };
}
