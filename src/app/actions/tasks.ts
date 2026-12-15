"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  createTaskSchema,
  deleteTaskSchema,
  extractTaskFieldErrors,
  type TaskStatus,
  updateTaskSchema,
  updateTaskStatusSchema,
} from "@/lib/validations/tasks";
import { createClient } from "@/utils/supabase/server";

export type TaskActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

async function getAuthenticatedClient() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return { supabase, user };
}

export async function createTaskAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create tasks.",
    };
  }

  const parsed = createTaskSchema.safeParse({
    title: String(formData.get("title") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    priority: formData.get("priority") ?? 3,
    due_date: String(formData.get("due_date") ?? ""),
    status: formData.get("status") ? String(formData.get("status")) : "todo",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractTaskFieldErrors(parsed.error.issues),
    };
  }

  const { title, notes, priority, due_date, status } = parsed.data;

  // Never pass user_id, id, created_at, or updated_at:
  // database defaults (auth.uid(), gen_random_uuid(), now()) and RLS enforce ownership.
  const { error } = await auth.supabase.from("tasks").insert({
    title,
    notes,
    priority,
    due_date,
    status,
    completed_at: status === "done" ? new Date().toISOString() : null,
    source: "manual",
  });

  if (error) {
    return {
      status: "error",
      message: "Unable to create task. Please try again.",
    };
  }

  revalidatePath("/tasks");

  return {
    status: "success",
    message: "Task created.",
  };
}

export async function updateTaskAction(
  _prevState: TaskActionState,
  formData: FormData
): Promise<TaskActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to edit tasks.",
    };
  }

  const parsed = updateTaskSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    title: String(formData.get("title") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    priority: formData.get("priority") ?? 3,
    due_date: String(formData.get("due_date") ?? ""),
    status: String(formData.get("status") ?? "todo"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractTaskFieldErrors(parsed.error.issues),
    };
  }

  const { id, title, notes, priority, due_date, status } = parsed.data;

  const updatePayload: {
    title: string;
    notes: string | null;
    priority: number;
    due_date: string | null;
    status: TaskStatus;
    completed_at?: string | null;
  } = {
    title,
    notes,
    priority,
    due_date,
    status,
  };

  if (status === "done") {
    updatePayload.completed_at = new Date().toISOString();
  } else if (status === "todo" || status === "in_progress") {
    updatePayload.completed_at = null;
  }

  const { data, error } = await auth.supabase
    .from("tasks")
    .update(updatePayload)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to update task. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Task not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/tasks");

  return {
    status: "success",
    message: "Task updated.",
  };
}

export async function updateTaskStatusAction(input: {
  id: string;
  status: TaskStatus;
}): Promise<TaskActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update tasks.",
    };
  }

  const parsed = updateTaskStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid status update request.",
    };
  }

  const { id, status } = parsed.data;

  const updatePayload: {
    status: TaskStatus;
    completed_at?: string | null;
  } = { status };

  if (status === "done") {
    updatePayload.completed_at = new Date().toISOString();
  } else if (status === "todo" || status === "in_progress") {
    updatePayload.completed_at = null;
  }

  const { data, error } = await auth.supabase
    .from("tasks")
    .update(updatePayload)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to update task status. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Task not found or you do not have permission to update it.",
    };
  }

  revalidatePath("/tasks");

  return {
    status: "success",
    message: status === "done" ? "Task marked as completed." : "Status updated.",
  };
}

export async function deleteTaskAction(input: {
  id: string;
}): Promise<TaskActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete tasks.",
    };
  }

  const parsed = deleteTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  const { data, error } = await auth.supabase
    .from("tasks")
    .delete()
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to delete task. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Task not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/tasks");

  return {
    status: "success",
    message: "Task deleted.",
  };
}
