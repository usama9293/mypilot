import {
  DEFAULT_LEARNING_TIMEZONE,
  DEFAULT_LEARNING_UNIT_LABEL,
  type LearningItemRow,
  type LearningSessionRow,
  type LearningStatus,
} from "@/lib/validations/learning";

export type LearningProgressSummary = {
  completedUnits: number;
  totalUnits: number | null;
  unitLabel: string;
  percentage: number | null;
  isTargetReached: boolean;
  isOverTarget: boolean;
  remainingUnits: number | null;
  formattedProgress: string;
};

export type LearningSessionStats = {
  sessionCount: number;
  totalMinutes: number;
  formattedTotalTime: string;
  totalLoggedUnits: number;
  lastSessionDate: string | null;
};

export type LearningOverviewStats = {
  totalItems: number;
  plannedCount: number;
  activeCount: number;
  pausedCount: number;
  completedCount: number;
  averageCompletionPercentage: number | null;
};

export type TargetDateStatus = {
  state: "none" | "completed" | "overdue" | "today" | "upcoming";
  daysDelta: number | null;
  label: string | null;
};

export function computeLearningProgress(
  item: Pick<LearningItemRow, "completed_units" | "total_units" | "unit_label">
): LearningProgressSummary {
  const completedUnits = Math.max(0, Math.trunc(item.completed_units));
  const totalUnits =
    item.total_units !== null && item.total_units > 0
      ? Math.trunc(item.total_units)
      : null;
  const unitLabel = item.unit_label.trim() || DEFAULT_LEARNING_UNIT_LABEL;

  if (totalUnits === null) {
    return {
      completedUnits,
      totalUnits: null,
      unitLabel,
      percentage: null,
      isTargetReached: false,
      isOverTarget: false,
      remainingUnits: null,
      formattedProgress: `${completedUnits.toLocaleString("en-US")} ${unitLabel} completed`,
    };
  }

  const rawPercentage = Math.round((completedUnits / totalUnits) * 100);
  const percentage = Math.min(100, Math.max(0, rawPercentage));
  const isTargetReached = completedUnits >= totalUnits;
  const isOverTarget = completedUnits > totalUnits;
  const remainingUnits = Math.max(0, totalUnits - completedUnits);

  return {
    completedUnits,
    totalUnits,
    unitLabel,
    percentage,
    isTargetReached,
    isOverTarget,
    remainingUnits,
    formattedProgress: `${completedUnits.toLocaleString("en-US")} / ${totalUnits.toLocaleString("en-US")} ${unitLabel}`,
  };
}

export function formatStudyMinutes(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
    return "0m";
  }

  const rounded = Math.trunc(totalMinutes);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}m`;
}

export function computeItemSessionStats(
  sessions: Array<
    Pick<LearningSessionRow, "minutes" | "units_completed" | "session_date">
  >
): LearningSessionStats {
  let totalMinutes = 0;
  let totalLoggedUnits = 0;
  let lastSessionDate: string | null = null;

  for (const session of sessions) {
    if (Number.isFinite(session.minutes) && session.minutes > 0) {
      totalMinutes += Math.trunc(session.minutes);
    }
    if (
      Number.isFinite(session.units_completed) &&
      session.units_completed > 0
    ) {
      totalLoggedUnits += Math.trunc(session.units_completed);
    }
    if (
      session.session_date &&
      (lastSessionDate === null || session.session_date > lastSessionDate)
    ) {
      lastSessionDate = session.session_date;
    }
  }

  return {
    sessionCount: sessions.length,
    totalMinutes,
    formattedTotalTime: formatStudyMinutes(totalMinutes),
    totalLoggedUnits,
    lastSessionDate,
  };
}

export function computeLearningOverviewStats(
  items: Array<
    Pick<LearningItemRow, "status" | "completed_units" | "total_units">
  >
): LearningOverviewStats {
  let plannedCount = 0;
  let activeCount = 0;
  let pausedCount = 0;
  let completedCount = 0;
  let percentageSum = 0;
  let targetedItemCount = 0;

  for (const item of items) {
    switch (item.status) {
      case "planned":
        plannedCount += 1;
        break;
      case "active":
        activeCount += 1;
        break;
      case "paused":
        pausedCount += 1;
        break;
      case "completed":
        completedCount += 1;
        break;
    }

    if (item.total_units !== null && item.total_units > 0) {
      const pct = Math.min(
        100,
        Math.max(0, Math.round((Math.max(0, item.completed_units) / item.total_units) * 100))
      );
      percentageSum += pct;
      targetedItemCount += 1;
    }
  }

  return {
    totalItems: items.length,
    plannedCount,
    activeCount,
    pausedCount,
    completedCount,
    averageCompletionPercentage:
      targetedItemCount > 0
        ? Math.round(percentageSum / targetedItemCount)
        : null,
  };
}

export function getLearningTodayIso(
  timezone?: string | null,
  now: Date = new Date()
): string {
  const candidateTz = timezone?.trim() || DEFAULT_LEARNING_TIMEZONE;

  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: candidateTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_LEARNING_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
}

function isoDateToUtcDayNumber(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  return Math.floor(utcMs / 86_400_000);
}

export function getTargetDateStatus(
  targetDate: string | null,
  todayIso: string,
  status: LearningStatus
): TargetDateStatus {
  if (!targetDate) {
    return { state: "none", daysDelta: null, label: null };
  }

  if (status === "completed") {
    return { state: "completed", daysDelta: null, label: `Target ${targetDate}` };
  }

  const targetDay = isoDateToUtcDayNumber(targetDate);
  const todayDay = isoDateToUtcDayNumber(todayIso);

  if (targetDay === null || todayDay === null) {
    return { state: "none", daysDelta: null, label: null };
  }

  const delta = targetDay - todayDay;

  if (delta < 0) {
    const overdueDays = Math.abs(delta);
    return {
      state: "overdue",
      daysDelta: delta,
      label:
        overdueDays === 1
          ? "1 day overdue"
          : `${overdueDays} days overdue`,
    };
  }

  if (delta === 0) {
    return { state: "today", daysDelta: 0, label: "Due today" };
  }

  return {
    state: "upcoming",
    daysDelta: delta,
    label: delta === 1 ? "1 day left" : `${delta} days left`,
  };
}

export function mapLearningDatabaseError(
  error: { code?: string | null; message?: string | null } | null | undefined,
  fallbackMessage: string
): string {
  if (!error) {
    return fallbackMessage;
  }

  const code = error.code ?? "";
  const message = error.message ?? "";

  if (code === "23503" || message.includes("learning_sessions_item_owner_fkey")) {
    return "Learning item not found or you do not have permission to log sessions for it.";
  }

  if (code === "23514") {
    if (message.includes("learning_items_completed_units_valid")) {
      return "Completed units would exceed the maximum allowed limit.";
    }
    if (message.includes("learning_items_resource_url_valid")) {
      return "Resource URL must be a valid http:// or https:// link.";
    }
    if (message.includes("learning_sessions_minutes_valid")) {
      return "Study minutes must be between 1 and 1440.";
    }
    if (message.includes("learning_sessions_units_completed_valid")) {
      return "Units completed must be between 0 and 100,000.";
    }
    return "The submitted values do not satisfy database validation rules.";
  }

  if (code === "22P02") {
    return "Invalid identifier or value format.";
  }

  if (code === "42501") {
    return "You do not have permission to perform this action.";
  }

  return fallbackMessage;
}
