import {
  enumerateIsoDates,
  getWeekday,
  getWeekRange,
  isValidIsoDate,
  resolveSafeWeekStartsOn,
} from "@/lib/calendar/dates";
import { isHabitScheduledForWeekday } from "@/lib/validations/habits";
import type { Tables } from "@/types/database";

export type CalendarTaskInput = Pick<
  Tables<"tasks">,
  "id" | "title" | "status" | "priority" | "due_date" | "sort_order"
>;

export type CalendarLearningItemInput = Pick<
  Tables<"learning_items">,
  | "id"
  | "title"
  | "item_type"
  | "status"
  | "unit_label"
  | "total_units"
  | "completed_units"
  | "target_date"
  | "sort_order"
>;

export type CalendarHabitInput = Pick<
  Tables<"habits">,
  | "id"
  | "name"
  | "frequency"
  | "target_count"
  | "days_of_week"
  | "color"
  | "archived_at"
  | "sort_order"
>;

export type CalendarHabitLogInput = Pick<
  Tables<"habit_logs">,
  "habit_id" | "log_date" | "count"
>;

export type CalendarTimeBlockInput = Pick<
  Tables<"planner_time_blocks">,
  | "id"
  | "title"
  | "block_date"
  | "start_minutes"
  | "end_minutes"
  | "category"
  | "notes"
>;

export function formatMinutesToClock(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.trunc(minutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function formatTimeBlockRange(
  startMinutes: number,
  endMinutes: number
): string {
  return `${formatMinutesToClock(startMinutes)}–${formatMinutesToClock(endMinutes)}`;
}

export type CalendarProjectedTask<
  T extends CalendarTaskInput = CalendarTaskInput,
> = {
  task: T;
  dueDate: string;
  isCompleted: boolean;
  isOverdue: boolean;
};

export type CalendarProjectedLearningDeadline<
  L extends CalendarLearningItemInput = CalendarLearningItemInput,
> = {
  item: L;
  targetDate: string;
  isCompleted: boolean;
  isOverdue: boolean;
};

export type CalendarProjectedHabit<
  H extends CalendarHabitInput = CalendarHabitInput,
> = {
  habit: H;
  dateIso: string;
  loggedCount: number;
  weekCount: number;
  targetCount: number;
  isCheckedInOnDay: boolean;
  isCompleted: boolean;
};

export type CalendarDayCounts = {
  timeBlocks: number;
  tasks: number;
  learningDeadlines: number;
  scheduledHabits: number;
  completedHabits: number;
  totalItems: number;
};

export type CalendarDayBucket<
  T extends CalendarTaskInput = CalendarTaskInput,
  L extends CalendarLearningItemInput = CalendarLearningItemInput,
  H extends CalendarHabitInput = CalendarHabitInput,
  B extends CalendarTimeBlockInput = CalendarTimeBlockInput,
> = {
  dateIso: string;
  weekday: number;
  isToday: boolean;
  isCurrentMonth: boolean;
  timeBlocks: B[];
  tasks: CalendarProjectedTask<T>[];
  learningDeadlines: CalendarProjectedLearningDeadline<L>[];
  habits: CalendarProjectedHabit<H>[];
  counts: CalendarDayCounts;
};

export type CalendarScheduleResult<
  T extends CalendarTaskInput = CalendarTaskInput,
  L extends CalendarLearningItemInput = CalendarLearningItemInput,
  H extends CalendarHabitInput = CalendarHabitInput,
  B extends CalendarTimeBlockInput = CalendarTimeBlockInput,
> = {
  days: CalendarDayBucket<T, L, H, B>[];
  daysByIso: Record<string, CalendarDayBucket<T, L, H, B>>;
  totals: {
    timeBlocks: number;
    tasks: number;
    learningDeadlines: number;
    scheduledHabitOccurrences: number;
    completedHabitOccurrences: number;
  };
};

function compareTasks<T extends CalendarTaskInput>(
  a: CalendarProjectedTask<T>,
  b: CalendarProjectedTask<T>
): number {
  if (a.isCompleted !== b.isCompleted) {
    return a.isCompleted ? 1 : -1;
  }
  if (a.task.priority !== b.task.priority) {
    return a.task.priority - b.task.priority;
  }
  if (a.task.sort_order !== b.task.sort_order) {
    return a.task.sort_order - b.task.sort_order;
  }
  return a.task.title.localeCompare(b.task.title);
}

function compareLearningDeadlines<L extends CalendarLearningItemInput>(
  a: CalendarProjectedLearningDeadline<L>,
  b: CalendarProjectedLearningDeadline<L>
): number {
  if (a.isCompleted !== b.isCompleted) {
    return a.isCompleted ? 1 : -1;
  }
  if (a.item.sort_order !== b.item.sort_order) {
    return a.item.sort_order - b.item.sort_order;
  }
  return a.item.title.localeCompare(b.item.title);
}

function compareHabits<H extends CalendarHabitInput>(a: H, b: H): number {
  if (a.sort_order !== b.sort_order) {
    return a.sort_order - b.sort_order;
  }
  return a.name.localeCompare(b.name);
}

function compareTimeBlocks<B extends CalendarTimeBlockInput>(
  a: B,
  b: B
): number {
  if (a.start_minutes !== b.start_minutes) {
    return a.start_minutes - b.start_minutes;
  }
  if (a.end_minutes !== b.end_minutes) {
    return a.end_minutes - b.end_minutes;
  }
  return a.title.localeCompare(b.title);
}

export function projectTimeBlocksByDate<B extends CalendarTimeBlockInput>(
  blocks: readonly B[],
  options: {
    startIso: string;
    endIso: string;
  }
): Record<string, B[]> {
  const { startIso, endIso } = options;
  if (!isValidIsoDate(startIso) || !isValidIsoDate(endIso) || endIso < startIso) {
    return {};
  }

  const byDate: Record<string, B[]> = {};

  for (const block of blocks) {
    const blockDate = block.block_date;
    if (!isValidIsoDate(blockDate)) {
      continue;
    }
    if (blockDate < startIso || blockDate > endIso) {
      continue;
    }

    const bucket = byDate[blockDate] ?? (byDate[blockDate] = []);
    bucket.push(block);
  }

  for (const dateIso of Object.keys(byDate)) {
    byDate[dateIso].sort(compareTimeBlocks);
  }

  return byDate;
}

export function projectTasksByDate<T extends CalendarTaskInput>(
  tasks: readonly T[],
  options: {
    startIso: string;
    endIso: string;
    todayIso: string;
    includeArchived?: boolean;
  }
): Record<string, CalendarProjectedTask<T>[]> {
  const { startIso, endIso, todayIso, includeArchived = false } = options;
  if (
    !isValidIsoDate(startIso) ||
    !isValidIsoDate(endIso) ||
    !isValidIsoDate(todayIso) ||
    endIso < startIso
  ) {
    return {};
  }

  const byDate: Record<string, CalendarProjectedTask<T>[]> = {};

  for (const task of tasks) {
    if (!includeArchived && task.status === "archived") {
      continue;
    }

    const dueDate = task.due_date;
    if (!isValidIsoDate(dueDate)) {
      continue;
    }

    if (dueDate < startIso || dueDate > endIso) {
      continue;
    }

    const isCompleted = task.status === "done";
    const isOverdue = !isCompleted && task.status !== "archived" && dueDate < todayIso;

    const bucket = byDate[dueDate] ?? (byDate[dueDate] = []);
    bucket.push({
      task,
      dueDate,
      isCompleted,
      isOverdue,
    });
  }

  for (const dateIso of Object.keys(byDate)) {
    byDate[dateIso].sort(compareTasks);
  }

  return byDate;
}

export function projectLearningDeadlinesByDate<
  L extends CalendarLearningItemInput,
>(
  items: readonly L[],
  options: {
    startIso: string;
    endIso: string;
    todayIso: string;
  }
): Record<string, CalendarProjectedLearningDeadline<L>[]> {
  const { startIso, endIso, todayIso } = options;
  if (
    !isValidIsoDate(startIso) ||
    !isValidIsoDate(endIso) ||
    !isValidIsoDate(todayIso) ||
    endIso < startIso
  ) {
    return {};
  }

  const byDate: Record<string, CalendarProjectedLearningDeadline<L>[]> = {};

  for (const item of items) {
    const targetDate = item.target_date;
    if (!isValidIsoDate(targetDate)) {
      continue;
    }

    if (targetDate < startIso || targetDate > endIso) {
      continue;
    }

    const isCompleted = item.status === "completed";
    const isOverdue = !isCompleted && targetDate < todayIso;

    const bucket = byDate[targetDate] ?? (byDate[targetDate] = []);
    bucket.push({
      item,
      targetDate,
      isCompleted,
      isOverdue,
    });
  }

  for (const dateIso of Object.keys(byDate)) {
    byDate[dateIso].sort(compareLearningDeadlines);
  }

  return byDate;
}

export function projectHabitsByDate<H extends CalendarHabitInput>(
  habits: readonly H[],
  logs: readonly CalendarHabitLogInput[],
  options: {
    startIso: string;
    endIso: string;
    weekStartsOn?: number | null;
    includeArchived?: boolean;
  }
): Record<string, CalendarProjectedHabit<H>[]> {
  const {
    startIso,
    endIso,
    weekStartsOn,
    includeArchived = false,
  } = options;

  if (
    !isValidIsoDate(startIso) ||
    !isValidIsoDate(endIso) ||
    endIso < startIso
  ) {
    return {};
  }

  const safeWeekStartsOn = resolveSafeWeekStartsOn(weekStartsOn);
  const dates = enumerateIsoDates(startIso, endIso);

  const eligibleHabits = habits
    .filter((habit) => includeArchived || habit.archived_at === null)
    .slice()
    .sort(compareHabits);

  // Index logs by habit_id -> log_date -> total count, and habit_id -> weekStartIso -> total count
  const dayCountByHabit = new Map<string, Map<string, number>>();
  const weekCountByHabit = new Map<string, Map<string, number>>();

  for (const log of logs) {
    if (!isValidIsoDate(log.log_date)) {
      continue;
    }
    const count =
      typeof log.count === "number" && Number.isFinite(log.count) && log.count > 0
        ? Math.trunc(log.count)
        : 0;
    if (count <= 0) {
      continue;
    }

    let habitDayMap = dayCountByHabit.get(log.habit_id);
    if (!habitDayMap) {
      habitDayMap = new Map<string, number>();
      dayCountByHabit.set(log.habit_id, habitDayMap);
    }
    habitDayMap.set(log.log_date, (habitDayMap.get(log.log_date) ?? 0) + count);

    const logWeekStartIso = getWeekRange(
      log.log_date,
      safeWeekStartsOn
    ).startIso;
    let habitWeekMap = weekCountByHabit.get(log.habit_id);
    if (!habitWeekMap) {
      habitWeekMap = new Map<string, number>();
      weekCountByHabit.set(log.habit_id, habitWeekMap);
    }
    habitWeekMap.set(
      logWeekStartIso,
      (habitWeekMap.get(logWeekStartIso) ?? 0) + count
    );
  }

  const byDate: Record<string, CalendarProjectedHabit<H>[]> = {};

  for (const dateIso of dates) {
    const weekday = getWeekday(dateIso);
    const weekStartIso = getWeekRange(dateIso, safeWeekStartsOn).startIso;
    const projectedForDay: CalendarProjectedHabit<H>[] = [];

    for (const habit of eligibleHabits) {
      if (!isHabitScheduledForWeekday(habit.days_of_week, weekday)) {
        continue;
      }

      const targetCount = Math.max(1, habit.target_count);
      const loggedCount = dayCountByHabit.get(habit.id)?.get(dateIso) ?? 0;
      const weekCount =
        weekCountByHabit.get(habit.id)?.get(weekStartIso) ?? 0;
      const isCheckedInOnDay = loggedCount > 0;
      const isCompleted =
        habit.frequency === "weekly"
          ? weekCount >= targetCount
          : loggedCount >= targetCount;

      projectedForDay.push({
        habit,
        dateIso,
        loggedCount,
        weekCount,
        targetCount,
        isCheckedInOnDay,
        isCompleted,
      });
    }

    byDate[dateIso] = projectedForDay;
  }

  return byDate;
}

export function buildCalendarSchedule<
  T extends CalendarTaskInput = CalendarTaskInput,
  L extends CalendarLearningItemInput = CalendarLearningItemInput,
  H extends CalendarHabitInput = CalendarHabitInput,
  B extends CalendarTimeBlockInput = CalendarTimeBlockInput,
>(options: {
  dates: readonly string[];
  todayIso: string;
  currentMonthIso: string;
  weekStartsOn?: number | null;
  tasks: readonly T[];
  learningItems: readonly L[];
  habits: readonly H[];
  habitLogs: readonly CalendarHabitLogInput[];
  timeBlocks?: readonly B[];
  includeArchivedTasks?: boolean;
  includeArchivedHabits?: boolean;
}): CalendarScheduleResult<T, L, H, B> {
  const {
    dates,
    todayIso,
    currentMonthIso,
    weekStartsOn,
    tasks,
    learningItems,
    habits,
    habitLogs,
    timeBlocks = [],
    includeArchivedTasks = false,
    includeArchivedHabits = false,
  } = options;

  const validDates = dates.filter(isValidIsoDate);
  if (validDates.length === 0 || !isValidIsoDate(todayIso)) {
    return {
      days: [],
      daysByIso: {},
      totals: {
        timeBlocks: 0,
        tasks: 0,
        learningDeadlines: 0,
        scheduledHabitOccurrences: 0,
        completedHabitOccurrences: 0,
      },
    };
  }

  const sortedDates = validDates.slice().sort();
  const startIso = sortedDates[0];
  const endIso = sortedDates[sortedDates.length - 1];

  const timeBlocksByDate = projectTimeBlocksByDate(timeBlocks, {
    startIso,
    endIso,
  });

  const tasksByDate = projectTasksByDate(tasks, {
    startIso,
    endIso,
    todayIso,
    includeArchived: includeArchivedTasks,
  });

  const learningByDate = projectLearningDeadlinesByDate(learningItems, {
    startIso,
    endIso,
    todayIso,
  });

  const habitsByDate = projectHabitsByDate(habits, habitLogs, {
    startIso,
    endIso,
    weekStartsOn,
    includeArchived: includeArchivedHabits,
  });

  const days: CalendarDayBucket<T, L, H, B>[] = [];
  const daysByIso: Record<string, CalendarDayBucket<T, L, H, B>> = {};

  let totalTimeBlocks = 0;
  let totalTasks = 0;
  let totalLearningDeadlines = 0;
  let totalScheduledHabits = 0;
  let totalCompletedHabits = 0;

  for (const dateIso of validDates) {
    const dayTimeBlocks = timeBlocksByDate[dateIso] ?? [];
    const dayTasks = tasksByDate[dateIso] ?? [];
    const dayLearning = learningByDate[dateIso] ?? [];
    const dayHabits = habitsByDate[dateIso] ?? [];
    const completedHabits = dayHabits.filter((h) => h.isCompleted).length;

    const bucket: CalendarDayBucket<T, L, H, B> = {
      dateIso,
      weekday: getWeekday(dateIso),
      isToday: dateIso === todayIso,
      isCurrentMonth: dateIso.slice(0, 7) === currentMonthIso,
      timeBlocks: dayTimeBlocks,
      tasks: dayTasks,
      learningDeadlines: dayLearning,
      habits: dayHabits,
      counts: {
        timeBlocks: dayTimeBlocks.length,
        tasks: dayTasks.length,
        learningDeadlines: dayLearning.length,
        scheduledHabits: dayHabits.length,
        completedHabits,
        totalItems:
          dayTimeBlocks.length +
          dayTasks.length +
          dayLearning.length +
          dayHabits.length,
      },
    };

    days.push(bucket);
    daysByIso[dateIso] = bucket;

    totalTimeBlocks += dayTimeBlocks.length;
    totalTasks += dayTasks.length;
    totalLearningDeadlines += dayLearning.length;
    totalScheduledHabits += dayHabits.length;
    totalCompletedHabits += completedHabits;
  }

  return {
    days,
    daysByIso,
    totals: {
      timeBlocks: totalTimeBlocks,
      tasks: totalTasks,
      learningDeadlines: totalLearningDeadlines,
      scheduledHabitOccurrences: totalScheduledHabits,
      completedHabitOccurrences: totalCompletedHabits,
    },
  };
}
