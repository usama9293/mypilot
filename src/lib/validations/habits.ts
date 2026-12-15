import { z } from "zod";
import type { Tables } from "@/types/database";

export type HabitRow = Tables<"habits">;
export type HabitLogRow = Tables<"habit_logs">;

export const DEFAULT_HABIT_TIMEZONE = "Asia/Karachi";
export const DEFAULT_WEEK_STARTS_ON = 1;

export const HABIT_FREQUENCIES = ["daily", "weekly"] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

export const HABIT_FILTERS = ["active", "daily", "weekly", "archived"] as const;
export type HabitFilter = (typeof HABIT_FILTERS)[number];

export const FREQUENCY_LABELS: Record<HabitFrequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
};

// Ordered Monday–Sunday in UI, stored as Postgres weekday integers (0 = Sunday .. 6 = Saturday)
export const WEEKDAY_OPTIONS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 0, short: "Sun", label: "Sunday" },
] as const;

export const HABIT_COLOR_OPTIONS = [
  { value: "#18181b", label: "Graphite" },
  { value: "#10b981", label: "Emerald" },
  { value: "#0ea5e9", label: "Sky" },
  { value: "#6366f1", label: "Indigo" },
  { value: "#f59e0b", label: "Amber" },
  { value: "#f43f5e", label: "Rose" },
] as const;

export const DEFAULT_HABIT_COLOR = HABIT_COLOR_OPTIONS[0].value;

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const optionalDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Description must be 2,000 characters or fewer.")
  .transform((value) => (value.length === 0 ? null : value));

const frequencySchema = z.enum(HABIT_FREQUENCIES, {
  error: "Please choose Daily or Weekly.",
});

const targetCountSchema = z.coerce
  .number()
  .int("Target count must be a whole number.")
  .min(1, "Target count must be at least 1.")
  .max(100, "Target count must be 100 or fewer.");

const daysOfWeekSchema = z
  .array(
    z.coerce
      .number()
      .int("Weekday must be a whole number.")
      .min(0, "Weekday must be between 0 and 6.")
      .max(6, "Weekday must be between 0 and 6.")
  )
  .transform((days) => {
    const unique = Array.from(new Set(days)).sort((a, b) => a - b);
    return unique.length === 0 ? null : unique;
  });

const optionalColorSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || HEX_COLOR_REGEX.test(value), {
    message: "Please select a valid color.",
  })
  .transform((value) => (value.length === 0 ? null : value.toLowerCase()));

export const createHabitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(120, "Name must be 120 characters or fewer."),
  description: optionalDescriptionSchema,
  frequency: frequencySchema.default("daily"),
  target_count: targetCountSchema.default(1),
  days_of_week: daysOfWeekSchema,
  color: optionalColorSchema,
});

export const updateHabitSchema = z.object({
  id: z.uuid("Invalid habit identifier."),
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(120, "Name must be 120 characters or fewer."),
  description: optionalDescriptionSchema,
  frequency: frequencySchema,
  target_count: targetCountSchema,
  days_of_week: daysOfWeekSchema,
  color: optionalColorSchema,
});

export const archiveHabitSchema = z.object({
  id: z.uuid("Invalid habit identifier."),
  archived: z.boolean(),
});

export const habitCheckInSchema = z.object({
  habitId: z.uuid("Invalid habit identifier."),
});

export const undoHabitCheckInSchema = z.object({
  habitId: z.uuid("Invalid habit identifier."),
});

export type HabitDateContext = {
  timezone: string;
  todayIso: string;
  todayWeekday: number;
  weekStartIso: string;
  weekEndIso: string;
};

function formatUtcIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getHabitDateContext(
  timezone?: string | null,
  weekStartsOn?: number | null,
  now: Date = new Date()
): HabitDateContext {
  const candidateTz = timezone?.trim() || DEFAULT_HABIT_TIMEZONE;
  let resolvedTz = candidateTz;
  let todayIso: string;

  try {
    todayIso = new Intl.DateTimeFormat("en-CA", {
      timeZone: resolvedTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    resolvedTz = DEFAULT_HABIT_TIMEZONE;
    todayIso = new Intl.DateTimeFormat("en-CA", {
      timeZone: resolvedTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }

  const [year, month, day] = todayIso.split("-").map(Number);
  const todayUtc = new Date(Date.UTC(year, month - 1, day));
  const todayWeekday = todayUtc.getUTCDay();

  const normalizedWeekStart =
    typeof weekStartsOn === "number" &&
    Number.isInteger(weekStartsOn) &&
    weekStartsOn >= 0 &&
    weekStartsOn <= 6
      ? weekStartsOn
      : DEFAULT_WEEK_STARTS_ON;

  const daysSinceWeekStart = (todayWeekday - normalizedWeekStart + 7) % 7;
  const weekStartUtc = new Date(todayUtc);
  weekStartUtc.setUTCDate(todayUtc.getUTCDate() - daysSinceWeekStart);

  const weekEndUtc = new Date(weekStartUtc);
  weekEndUtc.setUTCDate(weekStartUtc.getUTCDate() + 6);

  return {
    timezone: resolvedTz,
    todayIso,
    todayWeekday,
    weekStartIso: formatUtcIsoDate(weekStartUtc),
    weekEndIso: formatUtcIsoDate(weekEndUtc),
  };
}

export function isHabitScheduledForWeekday(
  daysOfWeek: number[] | null,
  weekday: number
): boolean {
  if (!daysOfWeek || daysOfWeek.length === 0) {
    return true;
  }
  return daysOfWeek.includes(weekday);
}

export type HabitProgress = {
  current: number;
  target: number;
  todayCount: number;
  weekCount: number;
  isCompleted: boolean;
  percentage: number;
};

export function computeHabitProgress(
  habit: Pick<HabitRow, "frequency" | "target_count">,
  todayCount: number,
  weekCount: number
): HabitProgress {
  const target = Math.max(1, habit.target_count);
  const current = habit.frequency === "weekly" ? weekCount : todayCount;
  const isCompleted = current >= target;
  const percentage = Math.min(100, Math.round((current / target) * 100));

  return {
    current,
    target,
    todayCount,
    weekCount,
    isCompleted,
    percentage,
  };
}

export function extractHabitFieldErrors(
  issues: z.ZodIssue[]
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  return fieldErrors;
}

export function isHabitFrequency(value: string): value is HabitFrequency {
  return (HABIT_FREQUENCIES as readonly string[]).includes(value);
}

export function formatWeekdays(days: number[] | null): string | null {
  if (!days || days.length === 0) {
    return null;
  }

  const daySet = new Set(days);
  if (daySet.size === 7) {
    return "Every day";
  }

  const labels = WEEKDAY_OPTIONS.filter((option) =>
    daySet.has(option.value)
  ).map((option) => option.short);

  return labels.length > 0 ? labels.join(", ") : null;
}
