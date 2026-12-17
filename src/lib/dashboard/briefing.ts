import {
  type DailyGreeting,
  type DashboardDateContext,
  formatTimestampToLocalDateIso,
  getDailyGreeting,
} from "@/lib/dashboard/date-context";
import {
  DEFAULT_FINANCE_CURRENCY,
  formatMinorAmount,
  isSupportedCurrency,
  normalizeSupportedCurrency,
  type SupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";
import {
  normalizeMonthlyCurrencyTotals,
  type RpcMonthlyCurrencyRow,
} from "@/lib/finance/reporting";
import {
  computeLearningProgress,
  formatStudyMinutes,
  getTargetDateStatus,
  type LearningProgressSummary,
  type TargetDateStatus,
} from "@/lib/learning/progress";
import {
  computeHabitProgress,
  type HabitLogRow,
  type HabitProgress,
  type HabitRow,
  isHabitScheduledForWeekday,
} from "@/lib/validations/habits";
import {
  isLearningStatus,
  type LearningItemRow,
  type LearningSessionRow,
  type LearningStatus,
} from "@/lib/validations/learning";
import type { TaskRow } from "@/lib/validations/tasks";

export type DashboardTaskInput = Pick<
  TaskRow,
  "id" | "title" | "status" | "priority" | "due_date" | "completed_at" | "sort_order"
>;

export type DashboardFocusTask = DashboardTaskInput & {
  isOverdue: boolean;
  isDueToday: boolean;
};

export type TasksBriefingSection = {
  overdueCount: number;
  dueTodayCount: number;
  completedTodayCount: number;
  openCount: number;
  focusTasks: DashboardFocusTask[];
  error?: string;
};

export type DashboardHabitInput = Pick<
  HabitRow,
  | "id"
  | "name"
  | "frequency"
  | "target_count"
  | "days_of_week"
  | "color"
  | "archived_at"
  | "sort_order"
>;

export type DashboardHabitLogInput = Pick<
  HabitLogRow,
  "habit_id" | "log_date" | "count"
>;

export type DashboardHabitItem = {
  habit: DashboardHabitInput;
  progress: HabitProgress;
};

export type HabitsBriefingSection = {
  scheduledCount: number;
  completedCount: number;
  remainingCount: number;
  completionPercentage: number | null;
  items: DashboardHabitItem[];
  error?: string;
};

export type DashboardFinanceCurrencySummary = {
  currency: SupportedCurrency;
  totalIncomeMinor: string;
  totalExpenseMinor: string;
  netMinor: string;
  transactionCount: string;
  formattedIncome: string;
  formattedExpense: string;
  formattedNet: string;
  netDirection: "positive" | "negative" | "zero";
};

export type FinanceBriefingSection = {
  defaultCurrency: SupportedCurrency;
  currencies: DashboardFinanceCurrencySummary[];
  primarySummary: DashboardFinanceCurrencySummary | null;
  pendingRecurringCount: number | null;
  hasMalformedData: boolean;
  error?: string;
};

export type DashboardLearningItemInput = Pick<
  LearningItemRow,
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

export type DashboardLearningSessionInput = Pick<
  LearningSessionRow,
  "session_date" | "minutes" | "units_completed"
>;

export type DashboardLearningItem = {
  item: DashboardLearningItemInput;
  progress: LearningProgressSummary;
  targetStatus: TargetDateStatus;
};

export type LearningBriefingSection = {
  activeItemsCount: number;
  activeItems: DashboardLearningItem[];
  weeklyStudyMinutes: number;
  formattedWeeklyStudyTime: string;
  weeklySessionCount: number;
  weeklyUnitsCompleted: number;
  error?: string;
};

export type DashboardBriefing = {
  displayName: string;
  greeting: DailyGreeting;
  dateContext: DashboardDateContext;
  defaultCurrency: SupportedCurrency;
  tasks: TasksBriefingSection;
  habits: HabitsBriefingSection;
  finance: FinanceBriefingSection;
  learning: LearningBriefingSection;
};

export function resolveSafeDefaultCurrency(
  currency?: string | null
): SupportedCurrency {
  const trimmed = currency?.trim().toUpperCase();
  if (trimmed && isSupportedCurrency(trimmed)) {
    return normalizeSupportedCurrency(trimmed);
  }
  return DEFAULT_FINANCE_CURRENCY;
}

export function buildTasksBriefingSection(
  tasks: ReadonlyArray<DashboardTaskInput>,
  dateContext: Pick<DashboardDateContext, "todayIso" | "timezone">,
  options?: { maxFocusTasks?: number; error?: string }
): TasksBriefingSection {
  if (options?.error) {
    return {
      overdueCount: 0,
      dueTodayCount: 0,
      completedTodayCount: 0,
      openCount: 0,
      focusTasks: [],
      error: options.error,
    };
  }

  const maxFocusTasks = options?.maxFocusTasks ?? 8;
  let overdueCount = 0;
  let dueTodayCount = 0;
  let completedTodayCount = 0;
  let openCount = 0;
  const focusCandidates: DashboardFocusTask[] = [];

  for (const task of tasks) {
    const isOpen = task.status === "todo" || task.status === "in_progress";

    if (isOpen) {
      openCount += 1;
      const isOverdue =
        task.due_date !== null && task.due_date < dateContext.todayIso;
      const isDueToday =
        task.due_date !== null && task.due_date === dateContext.todayIso;

      if (isOverdue) {
        overdueCount += 1;
        focusCandidates.push({ ...task, isOverdue: true, isDueToday: false });
      } else if (isDueToday) {
        dueTodayCount += 1;
        focusCandidates.push({ ...task, isOverdue: false, isDueToday: true });
      }
      continue;
    }

    if (task.status === "done" && task.completed_at) {
      const completedDateIso = formatTimestampToLocalDateIso(
        task.completed_at,
        dateContext.timezone
      );
      if (completedDateIso === dateContext.todayIso) {
        completedTodayCount += 1;
      }
    }
  }

  focusCandidates.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) {
      return a.isOverdue ? -1 : 1;
    }
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    const dueA = a.due_date ?? "";
    const dueB = b.due_date ?? "";
    if (dueA !== dueB) {
      return dueA < dueB ? -1 : 1;
    }
    return a.sort_order - b.sort_order;
  });

  return {
    overdueCount,
    dueTodayCount,
    completedTodayCount,
    openCount,
    focusTasks: focusCandidates.slice(0, Math.max(0, maxFocusTasks)),
  };
}

export function buildHabitsBriefingSection(
  habits: ReadonlyArray<DashboardHabitInput>,
  weekLogs: ReadonlyArray<DashboardHabitLogInput>,
  dateContext: Pick<
    DashboardDateContext,
    "todayIso" | "todayWeekday" | "weekStartIso" | "weekEndIso"
  >,
  options?: { error?: string }
): HabitsBriefingSection {
  if (options?.error) {
    return {
      scheduledCount: 0,
      completedCount: 0,
      remainingCount: 0,
      completionPercentage: null,
      items: [],
      error: options.error,
    };
  }

  const todayCountByHabit = new Map<string, number>();
  const weekCountByHabit = new Map<string, number>();

  for (const log of weekLogs) {
    if (
      log.log_date < dateContext.weekStartIso ||
      log.log_date > dateContext.weekEndIso
    ) {
      continue;
    }

    const count =
      Number.isFinite(log.count) && log.count > 0 ? Math.trunc(log.count) : 0;
    if (count === 0) continue;

    weekCountByHabit.set(
      log.habit_id,
      (weekCountByHabit.get(log.habit_id) ?? 0) + count
    );

    if (log.log_date === dateContext.todayIso) {
      todayCountByHabit.set(
        log.habit_id,
        (todayCountByHabit.get(log.habit_id) ?? 0) + count
      );
    }
  }

  const scheduledItems: DashboardHabitItem[] = [];
  let completedCount = 0;

  for (const habit of habits) {
    if (habit.archived_at !== null) {
      continue;
    }

    if (!isHabitScheduledForWeekday(habit.days_of_week, dateContext.todayWeekday)) {
      continue;
    }

    const todayCount = todayCountByHabit.get(habit.id) ?? 0;
    const weekCount = weekCountByHabit.get(habit.id) ?? 0;
    const progress = computeHabitProgress(habit, todayCount, weekCount);

    if (progress.isCompleted) {
      completedCount += 1;
    }

    scheduledItems.push({ habit, progress });
  }

  scheduledItems.sort((a, b) => {
    if (a.progress.isCompleted !== b.progress.isCompleted) {
      return a.progress.isCompleted ? 1 : -1;
    }
    return a.habit.sort_order - b.habit.sort_order;
  });

  const scheduledCount = scheduledItems.length;
  const remainingCount = Math.max(0, scheduledCount - completedCount);
  const completionPercentage =
    scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : null;

  return {
    scheduledCount,
    completedCount,
    remainingCount,
    completionPercentage,
    items: scheduledItems,
  };
}

export function buildFinanceBriefingSection(
  rpcRows: ReadonlyArray<RpcMonthlyCurrencyRow>,
  defaultCurrencyInput: string | null | undefined,
  pendingRecurringCount: number | null,
  options?: { error?: string }
): FinanceBriefingSection {
  const defaultCurrency = resolveSafeDefaultCurrency(defaultCurrencyInput);

  if (options?.error) {
    return {
      defaultCurrency,
      currencies: [],
      primarySummary: null,
      pendingRecurringCount:
        typeof pendingRecurringCount === "number" &&
        Number.isInteger(pendingRecurringCount) &&
        pendingRecurringCount >= 0
          ? pendingRecurringCount
          : null,
      hasMalformedData: false,
      error: options.error,
    };
  }

  const { totals, hasMalformedRow } = normalizeMonthlyCurrencyTotals(rpcRows);

  const currencies: DashboardFinanceCurrencySummary[] = [];

  for (const row of totals) {
    if (!isSupportedCurrency(row.currency)) {
      continue;
    }

    const currency = normalizeSupportedCurrency(row.currency);
    const incomeBigInt = toExactBigInt(row.totalIncomeMinor);
    const expenseBigInt = toExactBigInt(row.totalExpenseMinor);
    const netBigInt = toExactBigInt(row.netMinor);

    const netDirection: "positive" | "negative" | "zero" =
      netBigInt > BigInt(0)
        ? "positive"
        : netBigInt < BigInt(0)
          ? "negative"
          : "zero";

    currencies.push({
      currency,
      totalIncomeMinor: row.totalIncomeMinor,
      totalExpenseMinor: row.totalExpenseMinor,
      netMinor: row.netMinor,
      transactionCount: row.transactionCount,
      formattedIncome: formatMinorAmount(incomeBigInt, currency),
      formattedExpense: formatMinorAmount(expenseBigInt, currency),
      formattedNet: formatMinorAmount(netBigInt, currency),
      netDirection,
    });
  }

  currencies.sort((a, b) => {
    if (a.currency === defaultCurrency && b.currency !== defaultCurrency) {
      return -1;
    }
    if (b.currency === defaultCurrency && a.currency !== defaultCurrency) {
      return 1;
    }
    return a.currency.localeCompare(b.currency);
  });

  const primarySummary = currencies[0] ?? null;

  return {
    defaultCurrency,
    currencies,
    primarySummary,
    pendingRecurringCount:
      typeof pendingRecurringCount === "number" &&
      Number.isInteger(pendingRecurringCount) &&
      pendingRecurringCount >= 0
        ? pendingRecurringCount
        : null,
    hasMalformedData: hasMalformedRow,
  };
}

export function buildLearningBriefingSection(
  items: ReadonlyArray<DashboardLearningItemInput>,
  weekSessions: ReadonlyArray<DashboardLearningSessionInput>,
  dateContext: Pick<
    DashboardDateContext,
    "todayIso" | "weekStartIso" | "weekEndIso"
  >,
  options?: {
    totalActiveCount?: number | null;
    maxItems?: number;
    error?: string;
  }
): LearningBriefingSection {
  if (options?.error) {
    return {
      activeItemsCount: 0,
      activeItems: [],
      weeklyStudyMinutes: 0,
      formattedWeeklyStudyTime: "0m",
      weeklySessionCount: 0,
      weeklyUnitsCompleted: 0,
      error: options.error,
    };
  }

  const maxItems = options?.maxItems ?? 4;
  const activeOnly = items.filter((item) => item.status === "active");

  const activeItems: DashboardLearningItem[] = activeOnly
    .slice(0, Math.max(0, maxItems))
    .map((item) => {
      const status: LearningStatus = isLearningStatus(item.status)
        ? item.status
        : "active";
      return {
        item,
        progress: computeLearningProgress(item),
        targetStatus: getTargetDateStatus(
          item.target_date,
          dateContext.todayIso,
          status
        ),
      };
    });

  let weeklyStudyMinutes = 0;
  let weeklySessionCount = 0;
  let weeklyUnitsCompleted = 0;

  for (const session of weekSessions) {
    if (
      session.session_date < dateContext.weekStartIso ||
      session.session_date > dateContext.weekEndIso
    ) {
      continue;
    }

    weeklySessionCount += 1;
    if (Number.isFinite(session.minutes) && session.minutes > 0) {
      weeklyStudyMinutes += Math.trunc(session.minutes);
    }
    if (
      Number.isFinite(session.units_completed) &&
      session.units_completed > 0
    ) {
      weeklyUnitsCompleted += Math.trunc(session.units_completed);
    }
  }

  const resolvedActiveCount =
    typeof options?.totalActiveCount === "number" &&
    Number.isInteger(options.totalActiveCount) &&
    options.totalActiveCount >= 0
      ? options.totalActiveCount
      : activeOnly.length;

  return {
    activeItemsCount: resolvedActiveCount,
    activeItems,
    weeklyStudyMinutes,
    formattedWeeklyStudyTime: formatStudyMinutes(weeklyStudyMinutes),
    weeklySessionCount,
    weeklyUnitsCompleted,
  };
}

export function buildDashboardBriefing(input: {
  displayName?: string | null;
  defaultCurrency?: string | null;
  dateContext: DashboardDateContext;
  tasks: {
    rows: ReadonlyArray<DashboardTaskInput>;
    maxFocusTasks?: number;
    error?: string;
  };
  habits: {
    rows: ReadonlyArray<DashboardHabitInput>;
    weekLogs: ReadonlyArray<DashboardHabitLogInput>;
    error?: string;
  };
  finance: {
    monthlyCurrencyRows: ReadonlyArray<RpcMonthlyCurrencyRow>;
    pendingRecurringCount: number | null;
    error?: string;
  };
  learning: {
    items: ReadonlyArray<DashboardLearningItemInput>;
    weekSessions: ReadonlyArray<DashboardLearningSessionInput>;
    totalActiveCount?: number | null;
    maxItems?: number;
    error?: string;
  };
}): DashboardBriefing {
  const displayName = input.displayName?.trim() || "Pilot";
  const defaultCurrency = resolveSafeDefaultCurrency(input.defaultCurrency);
  const greeting = getDailyGreeting(input.dateContext.localHour, displayName);

  return {
    displayName,
    greeting,
    dateContext: input.dateContext,
    defaultCurrency,
    tasks: buildTasksBriefingSection(input.tasks.rows, input.dateContext, {
      maxFocusTasks: input.tasks.maxFocusTasks,
      error: input.tasks.error,
    }),
    habits: buildHabitsBriefingSection(
      input.habits.rows,
      input.habits.weekLogs,
      input.dateContext,
      { error: input.habits.error }
    ),
    finance: buildFinanceBriefingSection(
      input.finance.monthlyCurrencyRows,
      defaultCurrency,
      input.finance.pendingRecurringCount,
      { error: input.finance.error }
    ),
    learning: buildLearningBriefingSection(
      input.learning.items,
      input.learning.weekSessions,
      input.dateContext,
      {
        totalActiveCount: input.learning.totalActiveCount,
        maxItems: input.learning.maxItems,
        error: input.learning.error,
      }
    ),
  };
}
