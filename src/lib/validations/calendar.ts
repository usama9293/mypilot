import { z } from "zod";
import { isValidIsoDate } from "@/lib/calendar/dates";
import type { Tables } from "@/types/database";

export type PlannerTimeBlockRow = Tables<"planner_time_blocks">;

export const TIME_BLOCK_CATEGORIES = [
  "focus",
  "task",
  "habit",
  "learning",
  "personal",
] as const;

export type TimeBlockCategory = (typeof TIME_BLOCK_CATEGORIES)[number];

export const TIME_BLOCK_CATEGORY_LABELS: Record<TimeBlockCategory, string> = {
  focus: "Focus",
  task: "Task",
  habit: "Habit",
  learning: "Learning",
  personal: "Personal",
};

export const MAX_TIME_BLOCK_TITLE_LENGTH = 160;
export const MAX_TIME_BLOCK_NOTES_LENGTH = 2000;
export const MIN_START_MINUTES = 0;
export const MAX_START_MINUTES = 1439;
export const MIN_END_MINUTES = 1;
export const MAX_END_MINUTES = 1440;

const INTEGER_STRING_REGEX = /^-?\d+$/;

function parseStrictMinutesInput(value: unknown): number {
  if (typeof value === "number") {
    return Number.isInteger(value) ? value : Number.NaN;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0 || !INTEGER_STRING_REGEX.test(trimmed)) {
      return Number.NaN;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : Number.NaN;
  }

  return Number.NaN;
}

const timeBlockTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(
    MAX_TIME_BLOCK_TITLE_LENGTH,
    `Title must be ${MAX_TIME_BLOCK_TITLE_LENGTH} characters or fewer.`
  );

const timeBlockDateSchema = z
  .string()
  .trim()
  .refine((value) => isValidIsoDate(value), {
    message: "Please enter a valid date (YYYY-MM-DD).",
  });

const startMinutesSchema = z
  .unknown()
  .transform((value) => parseStrictMinutesInput(value))
  .refine((value) => !Number.isNaN(value), {
    message: "Start time must be a whole number of minutes.",
  })
  .refine(
    (value) => value >= MIN_START_MINUTES && value <= MAX_START_MINUTES,
    {
      message: `Start time must be between ${MIN_START_MINUTES} and ${MAX_START_MINUTES}.`,
    }
  );

const endMinutesSchema = z
  .unknown()
  .transform((value) => parseStrictMinutesInput(value))
  .refine((value) => !Number.isNaN(value), {
    message: "End time must be a whole number of minutes.",
  })
  .refine((value) => value >= MIN_END_MINUTES && value <= MAX_END_MINUTES, {
    message: `End time must be between ${MIN_END_MINUTES} and ${MAX_END_MINUTES}.`,
  });

const timeBlockCategorySchema = z.enum(TIME_BLOCK_CATEGORIES, {
  error: "Please choose Focus, Task, Habit, Learning, or Personal.",
});

const optionalTimeBlockNotesSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === null || value === undefined) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  .refine(
    (value) => value === null || value.length <= MAX_TIME_BLOCK_NOTES_LENGTH,
    {
      message: `Notes must be ${MAX_TIME_BLOCK_NOTES_LENGTH.toLocaleString("en-US")} characters or fewer.`,
    }
  );

const timeBlockIdSchema = z.uuid("Invalid time block identifier.");

export const createTimeBlockSchema = z
  .object({
    title: timeBlockTitleSchema,
    block_date: timeBlockDateSchema,
    start_minutes: startMinutesSchema,
    end_minutes: endMinutesSchema,
    category: timeBlockCategorySchema.default("focus"),
    notes: optionalTimeBlockNotesSchema,
  })
  .strict()
  .refine((data) => data.end_minutes > data.start_minutes, {
    path: ["end_minutes"],
    message: "End time must be after start time.",
  });

export const updateTimeBlockSchema = z
  .object({
    id: timeBlockIdSchema,
    title: timeBlockTitleSchema,
    block_date: timeBlockDateSchema,
    start_minutes: startMinutesSchema,
    end_minutes: endMinutesSchema,
    category: timeBlockCategorySchema,
    notes: optionalTimeBlockNotesSchema,
  })
  .strict()
  .refine((data) => data.end_minutes > data.start_minutes, {
    path: ["end_minutes"],
    message: "End time must be after start time.",
  });

export const deleteTimeBlockSchema = z
  .object({
    id: timeBlockIdSchema,
  })
  .strict();

export type CreateTimeBlockInput = z.infer<typeof createTimeBlockSchema>;
export type UpdateTimeBlockInput = z.infer<typeof updateTimeBlockSchema>;
export type DeleteTimeBlockInput = z.infer<typeof deleteTimeBlockSchema>;

export function extractCalendarFieldErrors(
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

export function isTimeBlockCategory(value: string): value is TimeBlockCategory {
  return (TIME_BLOCK_CATEGORIES as readonly string[]).includes(value);
}
