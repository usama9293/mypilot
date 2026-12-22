import {
  createTimeBlockSchema,
  deleteTimeBlockSchema,
  extractCalendarFieldErrors,
  type TimeBlockCategory,
  updateTimeBlockSchema,
} from "@/lib/validations/calendar";

export type CalendarActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  timeBlockId?: string;
};

export type PermittedTimeBlockWritePayload = {
  title: string;
  block_date: string;
  start_minutes: number;
  end_minutes: number;
  category: TimeBlockCategory;
  notes: string | null;
};

export type TimeBlockActionDeps = {
  authenticate: () => Promise<{ userId: string } | null>;
  insertTimeBlock: (
    userId: string,
    payload: PermittedTimeBlockWritePayload
  ) => Promise<{ id: string } | { error: unknown }>;
  updateTimeBlock: (
    userId: string,
    id: string,
    payload: PermittedTimeBlockWritePayload
  ) => Promise<{ id: string } | { notFound: true } | { error: unknown }>;
  deleteTimeBlock: (
    userId: string,
    id: string
  ) => Promise<{ id: string } | { notFound: true } | { error: unknown }>;
  revalidateCalendar: () => void;
};

export function extractTimeBlockFormInput(
  formData: FormData,
  options?: { defaultBlankCategory?: boolean }
): Record<string, unknown> {
  const input = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of formData.entries()) {
    // Ignore Next.js internal Server Action metadata keys
    if (key.startsWith("$ACTION_")) {
      continue;
    }
    input[key] = typeof value === "string" ? value : "";
  }

  if (
    options?.defaultBlankCategory &&
    typeof input.category === "string" &&
    input.category.trim() === ""
  ) {
    input.category = "focus";
  }

  return input;
}

export async function executeCreateTimeBlock(
  rawInput: unknown,
  deps: TimeBlockActionDeps
): Promise<CalendarActionState> {
  let auth: { userId: string } | null = null;
  try {
    auth = await deps.authenticate();
  } catch {
    auth = null;
  }

  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create time blocks.",
    };
  }

  const parsed = createTimeBlockSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractCalendarFieldErrors(parsed.error.issues),
    };
  }

  const payload: PermittedTimeBlockWritePayload = {
    title: parsed.data.title,
    block_date: parsed.data.block_date,
    start_minutes: parsed.data.start_minutes,
    end_minutes: parsed.data.end_minutes,
    category: parsed.data.category,
    notes: parsed.data.notes,
  };

  let result: { id: string } | { error: unknown };
  try {
    result = await deps.insertTimeBlock(auth.userId, payload);
  } catch {
    return {
      status: "error",
      message: "Unable to create time block. Please try again.",
    };
  }

  if ("error" in result) {
    return {
      status: "error",
      message: "Unable to create time block. Please try again.",
    };
  }

  deps.revalidateCalendar();

  return {
    status: "success",
    message: "Time block created.",
    timeBlockId: result.id,
  };
}

export async function executeUpdateTimeBlock(
  rawInput: unknown,
  deps: TimeBlockActionDeps
): Promise<CalendarActionState> {
  let auth: { userId: string } | null = null;
  try {
    auth = await deps.authenticate();
  } catch {
    auth = null;
  }

  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to edit time blocks.",
    };
  }

  const parsed = updateTimeBlockSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractCalendarFieldErrors(parsed.error.issues),
    };
  }

  const { id, title, block_date, start_minutes, end_minutes, category, notes } =
    parsed.data;

  const payload: PermittedTimeBlockWritePayload = {
    title,
    block_date,
    start_minutes,
    end_minutes,
    category,
    notes,
  };

  let result: { id: string } | { notFound: true } | { error: unknown };
  try {
    result = await deps.updateTimeBlock(auth.userId, id, payload);
  } catch {
    return {
      status: "error",
      message: "Unable to update time block. Please try again.",
    };
  }

  if ("error" in result) {
    return {
      status: "error",
      message: "Unable to update time block. Please try again.",
    };
  }

  if ("notFound" in result) {
    return {
      status: "error",
      message:
        "Time block not found or you do not have permission to edit it.",
    };
  }

  deps.revalidateCalendar();

  return {
    status: "success",
    message: "Time block updated.",
    timeBlockId: result.id,
  };
}

export async function executeDeleteTimeBlock(
  rawInput: unknown,
  deps: TimeBlockActionDeps
): Promise<CalendarActionState> {
  let auth: { userId: string } | null = null;
  try {
    auth = await deps.authenticate();
  } catch {
    auth = null;
  }

  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete time blocks.",
    };
  }

  const parsed = deleteTimeBlockSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
      fieldErrors: extractCalendarFieldErrors(parsed.error.issues),
    };
  }

  let result: { id: string } | { notFound: true } | { error: unknown };
  try {
    result = await deps.deleteTimeBlock(auth.userId, parsed.data.id);
  } catch {
    return {
      status: "error",
      message: "Unable to delete time block. Please try again.",
    };
  }

  if ("error" in result) {
    return {
      status: "error",
      message: "Unable to delete time block. Please try again.",
    };
  }

  if ("notFound" in result) {
    return {
      status: "error",
      message:
        "Time block not found or you do not have permission to delete it.",
    };
  }

  deps.revalidateCalendar();

  return {
    status: "success",
    message: "Time block deleted.",
    timeBlockId: result.id,
  };
}
