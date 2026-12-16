"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { mapLearningDatabaseError } from "@/lib/learning/progress";
import {
  createLearningItemSchema,
  createStudySessionSchema,
  deleteLearningItemSchema,
  deleteStudySessionSchema,
  extractLearningFieldErrors,
  updateLearningItemSchema,
  updateStudySessionSchema,
} from "@/lib/validations/learning";
import { createClient } from "@/utils/supabase/server";

export type LearningActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  itemId?: string;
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

function getFormString(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw : "";
}

function revalidateLearningPaths(learningItemId?: string | null) {
  revalidatePath("/learning");
  if (learningItemId) {
    revalidatePath(`/learning/${learningItemId}`);
  }
}

export async function createLearningItemAction(
  _prevState: LearningActionState,
  formData: FormData
): Promise<LearningActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create learning items.",
    };
  }

  const rawStatus = getFormString(formData, "status").trim();

  const parsed = createLearningItemSchema.safeParse({
    title: getFormString(formData, "title"),
    item_type: getFormString(formData, "item_type"),
    status: rawStatus || "planned",
    unit_label: getFormString(formData, "unit_label"),
    total_units: getFormString(formData, "total_units"),
    completed_units: getFormString(formData, "completed_units"),
    target_date: getFormString(formData, "target_date"),
    resource_url: getFormString(formData, "resource_url"),
    notes: getFormString(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractLearningFieldErrors(parsed.error.issues),
    };
  }

  const {
    title,
    item_type,
    status,
    unit_label,
    total_units,
    completed_units,
    target_date,
    resource_url,
    notes,
  } = parsed.data;

  // Never pass user_id, id, created_at, or updated_at:
  // database defaults (auth.uid(), gen_random_uuid(), now()), column grants, and RLS enforce ownership.
  const { data, error } = await auth.supabase
    .from("learning_items")
    .insert({
      title,
      item_type,
      status,
      unit_label,
      total_units,
      completed_units,
      target_date,
      resource_url,
      notes,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      status: "error",
      message: mapLearningDatabaseError(
        error,
        "Unable to create learning item. Please try again."
      ),
    };
  }

  revalidateLearningPaths(data.id);

  return {
    status: "success",
    message: "Learning item created.",
    itemId: data.id,
  };
}

export async function updateLearningItemAction(
  _prevState: LearningActionState,
  formData: FormData
): Promise<LearningActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to edit learning items.",
    };
  }

  const parsed = updateLearningItemSchema.safeParse({
    id: getFormString(formData, "id"),
    title: getFormString(formData, "title"),
    item_type: getFormString(formData, "item_type"),
    status: getFormString(formData, "status"),
    unit_label: getFormString(formData, "unit_label"),
    total_units: getFormString(formData, "total_units"),
    completed_units: getFormString(formData, "completed_units"),
    target_date: getFormString(formData, "target_date"),
    resource_url: getFormString(formData, "resource_url"),
    notes: getFormString(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractLearningFieldErrors(parsed.error.issues),
    };
  }

  const {
    id,
    title,
    item_type,
    status,
    unit_label,
    total_units,
    completed_units,
    target_date,
    resource_url,
    notes,
  } = parsed.data;

  const { data, error } = await auth.supabase
    .from("learning_items")
    .update({
      title,
      item_type,
      status,
      unit_label,
      total_units,
      completed_units,
      target_date,
      resource_url,
      notes,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: mapLearningDatabaseError(
        error,
        "Unable to update learning item. Please try again."
      ),
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Learning item not found or you do not have permission to edit it.",
    };
  }

  revalidateLearningPaths(data.id);

  return {
    status: "success",
    message: "Learning item updated.",
    itemId: data.id,
  };
}

export async function deleteLearningItemAction(input: {
  id: string;
}): Promise<LearningActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete learning items.",
    };
  }

  const parsed = deleteLearningItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  const { data, error } = await auth.supabase
    .from("learning_items")
    .delete()
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: mapLearningDatabaseError(
        error,
        "Unable to delete learning item. Please try again."
      ),
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Learning item not found or you do not have permission to delete it.",
    };
  }

  revalidateLearningPaths(data.id);

  return {
    status: "success",
    message: "Learning item deleted.",
  };
}

export async function createStudySessionAction(
  _prevState: LearningActionState,
  formData: FormData
): Promise<LearningActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to log study sessions.",
    };
  }

  const parsed = createStudySessionSchema.safeParse({
    learning_item_id: getFormString(formData, "learning_item_id"),
    session_date: getFormString(formData, "session_date"),
    minutes: getFormString(formData, "minutes"),
    units_completed: getFormString(formData, "units_completed"),
    notes: getFormString(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractLearningFieldErrors(parsed.error.issues),
    };
  }

  const { learning_item_id, session_date, minutes, units_completed, notes } =
    parsed.data;

  // Never pass user_id, id, created_at, or updated_at, and never manually update
  // learning_items.completed_units or status: the database trigger handles progress sync atomically.
  const { error } = await auth.supabase.from("learning_sessions").insert({
    learning_item_id,
    session_date,
    minutes,
    units_completed,
    notes,
  });

  if (error) {
    return {
      status: "error",
      message: mapLearningDatabaseError(
        error,
        "Unable to log study session. Please try again."
      ),
    };
  }

  revalidateLearningPaths(learning_item_id);

  return {
    status: "success",
    message: "Study session logged.",
    itemId: learning_item_id,
  };
}

export async function updateStudySessionAction(
  _prevState: LearningActionState,
  formData: FormData
): Promise<LearningActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to edit study sessions.",
    };
  }

  // learning_item_id is immutable and intentionally not accepted on update.
  const parsed = updateStudySessionSchema.safeParse({
    id: getFormString(formData, "id"),
    session_date: getFormString(formData, "session_date"),
    minutes: getFormString(formData, "minutes"),
    units_completed: getFormString(formData, "units_completed"),
    notes: getFormString(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractLearningFieldErrors(parsed.error.issues),
    };
  }

  const { id, session_date, minutes, units_completed, notes } = parsed.data;

  // Database trigger applies the exact units_completed delta to learning_items.completed_units.
  const { data, error } = await auth.supabase
    .from("learning_sessions")
    .update({
      session_date,
      minutes,
      units_completed,
      notes,
    })
    .eq("id", id)
    .select("id, learning_item_id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: mapLearningDatabaseError(
        error,
        "Unable to update study session. Please try again."
      ),
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Study session not found or you do not have permission to edit it.",
    };
  }

  revalidateLearningPaths(data.learning_item_id);

  return {
    status: "success",
    message: "Study session updated.",
    itemId: data.learning_item_id,
  };
}

export async function deleteStudySessionAction(input: {
  id: string;
}): Promise<LearningActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete study sessions.",
    };
  }

  const parsed = deleteStudySessionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  // Database trigger subtracts OLD.units_completed from learning_items.completed_units (clamped >= 0).
  const { data, error } = await auth.supabase
    .from("learning_sessions")
    .delete()
    .eq("id", parsed.data.id)
    .select("id, learning_item_id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: mapLearningDatabaseError(
        error,
        "Unable to delete study session. Please try again."
      ),
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Study session not found or you do not have permission to delete it.",
    };
  }

  revalidateLearningPaths(data.learning_item_id);

  return {
    status: "success",
    message: "Study session deleted.",
    itemId: data.learning_item_id,
  };
}
