import { z } from "zod";
import type { Tables } from "@/types/database";

export type LearningItemRow = Tables<"learning_items">;
export type LearningSessionRow = Tables<"learning_sessions">;

export const DEFAULT_LEARNING_TIMEZONE = "Asia/Karachi";
export const DEFAULT_LEARNING_UNIT_LABEL = "lessons";

export const LEARNING_ITEM_TYPES = ["course", "book", "skill", "other"] as const;
export type LearningItemType = (typeof LEARNING_ITEM_TYPES)[number];

export const LEARNING_STATUSES = [
  "planned",
  "active",
  "paused",
  "completed",
] as const;
export type LearningStatus = (typeof LEARNING_STATUSES)[number];

export const LEARNING_FILTERS = [
  "all",
  "planned",
  "active",
  "paused",
  "completed",
] as const;
export type LearningFilter = (typeof LEARNING_FILTERS)[number];

export const LEARNING_TYPE_LABELS: Record<LearningItemType, string> = {
  course: "Course",
  book: "Book",
  skill: "Skill",
  other: "Other",
};

export const LEARNING_STATUS_LABELS: Record<LearningStatus, string> = {
  planned: "Planned",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

export const MAX_LEARNING_TITLE_LENGTH = 200;
export const MAX_LEARNING_UNIT_LABEL_LENGTH = 40;
export const MAX_LEARNING_TOTAL_UNITS = 1_000_000;
export const MAX_LEARNING_COMPLETED_UNITS = 10_000_000;
export const MAX_LEARNING_RESOURCE_URL_LENGTH = 2048;
export const MAX_LEARNING_ITEM_NOTES_LENGTH = 5000;
export const MAX_LEARNING_SESSION_MINUTES = 1440;
export const MAX_LEARNING_SESSION_UNITS = 100_000;
export const MAX_LEARNING_SESSION_NOTES_LENGTH = 2000;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const INTEGER_STRING_REGEX = /^-?\d+$/;

export function isValidLearningCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidLearningResourceUrl(value: string): boolean {
  if (
    value.length === 0 ||
    value.length > MAX_LEARNING_RESOURCE_URL_LENGTH ||
    /\s/.test(value)
  ) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseStrictIntegerInput(value: unknown): number | null | typeof Number.NaN {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isInteger(value) ? value : Number.NaN;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }
    if (!INTEGER_STRING_REGEX.test(trimmed)) {
      return Number.NaN;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : Number.NaN;
  }

  return Number.NaN;
}

const learningTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(
    MAX_LEARNING_TITLE_LENGTH,
    `Title must be ${MAX_LEARNING_TITLE_LENGTH} characters or fewer.`
  );

const learningItemTypeSchema = z.enum(LEARNING_ITEM_TYPES, {
  error: "Please choose Course, Book, Skill, or Other.",
});

const learningStatusSchema = z.enum(LEARNING_STATUSES, {
  error: "Please choose a valid status.",
});

const learningUnitLabelSchema = z
  .string()
  .trim()
  .transform((value) =>
    value.length === 0 ? DEFAULT_LEARNING_UNIT_LABEL : value
  )
  .refine((value) => value.length <= MAX_LEARNING_UNIT_LABEL_LENGTH, {
    message: `Unit label must be ${MAX_LEARNING_UNIT_LABEL_LENGTH} characters or fewer.`,
  });

const optionalTotalUnitsSchema = z
  .unknown()
  .transform((value) => parseStrictIntegerInput(value))
  .refine((value) => value === null || !Number.isNaN(value), {
    message: "Total units must be a whole number.",
  })
  .refine(
    (value) =>
      value === null || (value >= 1 && value <= MAX_LEARNING_TOTAL_UNITS),
    {
      message: `Total units must be between 1 and ${MAX_LEARNING_TOTAL_UNITS.toLocaleString("en-US")}.`,
    }
  )
  .transform((value) => (value === null ? null : value));

const completedUnitsSchema = z
  .unknown()
  .transform((value) => {
    const parsed = parseStrictIntegerInput(value);
    return parsed === null ? 0 : parsed;
  })
  .refine((value) => !Number.isNaN(value), {
    message: "Completed units must be a whole number.",
  })
  .refine(
    (value) => value >= 0 && value <= MAX_LEARNING_COMPLETED_UNITS,
    {
      message: `Completed units must be between 0 and ${MAX_LEARNING_COMPLETED_UNITS.toLocaleString("en-US")}.`,
    }
  );

const optionalTargetDateSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidLearningCalendarDate(value), {
    message: "Please enter a valid target date.",
  })
  .transform((value) => (value.length === 0 ? null : value));

const optionalResourceUrlSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidLearningResourceUrl(value), {
    message: "Resource URL must be a valid http:// or https:// link.",
  })
  .transform((value) => (value.length === 0 ? null : value));

const optionalItemNotesSchema = z
  .string()
  .trim()
  .max(
    MAX_LEARNING_ITEM_NOTES_LENGTH,
    `Notes must be ${MAX_LEARNING_ITEM_NOTES_LENGTH.toLocaleString("en-US")} characters or fewer.`
  )
  .transform((value) => (value.length === 0 ? null : value));

const requiredSessionDateSchema = z
  .string()
  .trim()
  .refine((value) => isValidLearningCalendarDate(value), {
    message: "Please enter a valid session date.",
  });

const sessionMinutesSchema = z
  .unknown()
  .transform((value) => parseStrictIntegerInput(value))
  .refine((value): value is number => value !== null && !Number.isNaN(value), {
    message: "Study minutes must be a whole number.",
  })
  .refine(
    (value) => value >= 1 && value <= MAX_LEARNING_SESSION_MINUTES,
    {
      message: `Study minutes must be between 1 and ${MAX_LEARNING_SESSION_MINUTES}.`,
    }
  );

const sessionUnitsCompletedSchema = z
  .unknown()
  .transform((value) => {
    const parsed = parseStrictIntegerInput(value);
    return parsed === null ? 0 : parsed;
  })
  .refine((value) => !Number.isNaN(value), {
    message: "Units completed must be a whole number.",
  })
  .refine(
    (value) => value >= 0 && value <= MAX_LEARNING_SESSION_UNITS,
    {
      message: `Units completed must be between 0 and ${MAX_LEARNING_SESSION_UNITS.toLocaleString("en-US")}.`,
    }
  );

const optionalSessionNotesSchema = z
  .string()
  .trim()
  .max(
    MAX_LEARNING_SESSION_NOTES_LENGTH,
    `Session notes must be ${MAX_LEARNING_SESSION_NOTES_LENGTH.toLocaleString("en-US")} characters or fewer.`
  )
  .transform((value) => (value.length === 0 ? null : value));

export const createLearningItemSchema = z.object({
  title: learningTitleSchema,
  item_type: learningItemTypeSchema,
  status: learningStatusSchema.default("planned"),
  unit_label: learningUnitLabelSchema,
  total_units: optionalTotalUnitsSchema,
  completed_units: completedUnitsSchema,
  target_date: optionalTargetDateSchema,
  resource_url: optionalResourceUrlSchema,
  notes: optionalItemNotesSchema,
});

export const updateLearningItemSchema = z.object({
  id: z.uuid("Invalid learning item identifier."),
  title: learningTitleSchema,
  item_type: learningItemTypeSchema,
  status: learningStatusSchema,
  unit_label: learningUnitLabelSchema,
  total_units: optionalTotalUnitsSchema,
  completed_units: completedUnitsSchema,
  target_date: optionalTargetDateSchema,
  resource_url: optionalResourceUrlSchema,
  notes: optionalItemNotesSchema,
});

export const deleteLearningItemSchema = z.object({
  id: z.uuid("Invalid learning item identifier."),
});

export const createStudySessionSchema = z.object({
  learning_item_id: z.uuid("Invalid learning item identifier."),
  session_date: requiredSessionDateSchema,
  minutes: sessionMinutesSchema,
  units_completed: sessionUnitsCompletedSchema,
  notes: optionalSessionNotesSchema,
});

export const updateStudySessionSchema = z.object({
  id: z.uuid("Invalid study session identifier."),
  session_date: requiredSessionDateSchema,
  minutes: sessionMinutesSchema,
  units_completed: sessionUnitsCompletedSchema,
  notes: optionalSessionNotesSchema,
});

export const deleteStudySessionSchema = z.object({
  id: z.uuid("Invalid study session identifier."),
});

export function extractLearningFieldErrors(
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

export function isLearningItemType(value: string): value is LearningItemType {
  return (LEARNING_ITEM_TYPES as readonly string[]).includes(value);
}

export function isLearningStatus(value: string): value is LearningStatus {
  return (LEARNING_STATUSES as readonly string[]).includes(value);
}
