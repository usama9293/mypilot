import { z } from "zod";
import type { Tables } from "@/types/database";

export type TaskRow = Tables<"tasks">;

export const TASK_STATUSES = [
  "todo",
  "in_progress",
  "done",
  "archived",
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = [1, 2, 3, 4] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_FILTERS = [
  "all",
  "today",
  "upcoming",
  "overdue",
  "completed",
] as const;

export type TaskFilter = (typeof TASK_FILTERS)[number];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Todo",
  in_progress: "In Progress",
  done: "Done",
  archived: "Archived",
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  1: "Urgent",
  2: "High",
  3: "Medium",
  4: "Low",
};

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value: string): boolean {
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

const optionalNotesSchema = z
  .string()
  .trim()
  .max(4000, "Description must be 4,000 characters or fewer.")
  .transform((value) => (value.length === 0 ? null : value));

const optionalDueDateSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidCalendarDate(value), {
    message: "Please enter a valid due date.",
  })
  .transform((value) => (value.length === 0 ? null : value));

const prioritySchema = z.coerce
  .number()
  .int("Priority must be a whole number.")
  .min(1, "Priority must be between 1 and 4.")
  .max(4, "Priority must be between 1 and 4.");

const statusSchema = z.enum(TASK_STATUSES, {
  error: "Please choose a valid status.",
});

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(200, "Title must be 200 characters or fewer."),
  notes: optionalNotesSchema,
  priority: prioritySchema.default(3),
  due_date: optionalDueDateSchema,
  status: statusSchema.default("todo"),
});

export const updateTaskSchema = z.object({
  id: z.uuid("Invalid task identifier."),
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(200, "Title must be 200 characters or fewer."),
  notes: optionalNotesSchema,
  priority: prioritySchema,
  due_date: optionalDueDateSchema,
  status: statusSchema,
});

export const updateTaskStatusSchema = z.object({
  id: z.uuid("Invalid task identifier."),
  status: statusSchema,
});

export const deleteTaskSchema = z.object({
  id: z.uuid("Invalid task identifier."),
});

export function extractTaskFieldErrors(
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

export function getTodayIsoInTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function isTaskPriority(value: number): value is TaskPriority {
  return (TASK_PRIORITIES as readonly number[]).includes(value);
}
