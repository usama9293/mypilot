"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  archiveHabitSchema,
  createHabitSchema,
  extractHabitFieldErrors,
  getHabitDateContext,
  habitCheckInSchema,
  isHabitScheduledForWeekday,
  undoHabitCheckInSchema,
  updateHabitSchema,
} from "@/lib/validations/habits";
import { createClient } from "@/utils/supabase/server";

export type HabitActionState = {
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

function getDaysFromFormData(formData: FormData): string[] {
  return formData
    .getAll("days_of_week")
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export async function createHabitAction(
  _prevState: HabitActionState,
  formData: FormData
): Promise<HabitActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create habits.",
    };
  }

  const parsed = createHabitSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
    frequency: formData.get("frequency")
      ? String(formData.get("frequency"))
      : "daily",
    target_count: formData.get("target_count") ?? 1,
    days_of_week: getDaysFromFormData(formData),
    color: String(formData.get("color") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractHabitFieldErrors(parsed.error.issues),
    };
  }

  const { name, description, frequency, target_count, days_of_week, color } =
    parsed.data;

  // Never accept user_id, id, created_at, or updated_at from browser input:
  // database defaults (auth.uid(), gen_random_uuid(), now()) and RLS enforce ownership.
  const { error } = await auth.supabase.from("habits").insert({
    name,
    description,
    frequency,
    target_count,
    days_of_week,
    color,
  });

  if (error) {
    return {
      status: "error",
      message: "Unable to create habit. Please try again.",
    };
  }

  revalidatePath("/habits");

  return {
    status: "success",
    message: "Habit created.",
  };
}

export async function updateHabitAction(
  _prevState: HabitActionState,
  formData: FormData
): Promise<HabitActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to edit habits.",
    };
  }

  const parsed = updateHabitSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
    frequency: String(formData.get("frequency") ?? "daily"),
    target_count: formData.get("target_count") ?? 1,
    days_of_week: getDaysFromFormData(formData),
    color: String(formData.get("color") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractHabitFieldErrors(parsed.error.issues),
    };
  }

  const {
    id,
    name,
    description,
    frequency,
    target_count,
    days_of_week,
    color,
  } = parsed.data;

  const { data, error } = await auth.supabase
    .from("habits")
    .update({
      name,
      description,
      frequency,
      target_count,
      days_of_week,
      color,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to update habit. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Habit not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/habits");

  return {
    status: "success",
    message: "Habit updated.",
  };
}

export async function archiveHabitAction(input: {
  id: string;
  archived: boolean;
}): Promise<HabitActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update habits.",
    };
  }

  const parsed = archiveHabitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid archive request.",
    };
  }

  const { id, archived } = parsed.data;

  const { data, error } = await auth.supabase
    .from("habits")
    .update({
      archived_at: archived ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to update habit archive status. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Habit not found or you do not have permission to update it.",
    };
  }

  revalidatePath("/habits");

  return {
    status: "success",
    message: archived ? "Habit archived." : "Habit restored.",
  };
}

export async function checkInHabitAction(input: {
  habitId: string;
}): Promise<HabitActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to check in.",
    };
  }

  const parsed = habitCheckInSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid check-in request.",
    };
  }

  const { habitId } = parsed.data;

  const [{ data: profile }, { data: habit, error: habitError }] =
    await Promise.all([
      auth.supabase
        .from("profiles")
        .select("timezone, week_starts_on")
        .eq("id", auth.user.id)
        .maybeSingle(),
      auth.supabase
        .from("habits")
        .select("id, frequency, target_count, days_of_week, archived_at")
        .eq("id", habitId)
        .maybeSingle(),
    ]);

  if (habitError || !habit) {
    return {
      status: "error",
      message: "Habit not found or you do not have permission to check in.",
    };
  }

  if (habit.archived_at !== null) {
    return {
      status: "error",
      message: "Archived habits cannot be checked in.",
    };
  }

  const dateCtx = getHabitDateContext(
    profile?.timezone,
    profile?.week_starts_on
  );

  if (!isHabitScheduledForWeekday(habit.days_of_week, dateCtx.todayWeekday)) {
    return {
      status: "error",
      message: "This habit is not scheduled for today.",
    };
  }

  const { data: weekLogs, error: logsError } = await auth.supabase
    .from("habit_logs")
    .select("id, log_date, count")
    .eq("habit_id", habit.id)
    .gte("log_date", dateCtx.weekStartIso)
    .lte("log_date", dateCtx.weekEndIso);

  if (logsError) {
    return {
      status: "error",
      message: "Unable to load check-in history. Please try again.",
    };
  }

  const todayLog =
    (weekLogs ?? []).find((log) => log.log_date === dateCtx.todayIso) ?? null;
  const weekTotal = (weekLogs ?? []).reduce((sum, log) => sum + log.count, 0);

  if (habit.frequency === "daily" && todayLog && todayLog.count >= habit.target_count) {
    return {
      status: "success",
      message: "Already completed for today.",
    };
  }

  if (habit.frequency === "weekly" && weekTotal >= habit.target_count) {
    return {
      status: "success",
      message: "Weekly target already completed.",
    };
  }

  if (todayLog) {
    const { data: updated, error: updateError } = await auth.supabase
      .from("habit_logs")
      .update({ count: todayLog.count + 1 })
      .eq("id", todayLog.id)
      .select("id")
      .maybeSingle();

    if (updateError || !updated) {
      return {
        status: "error",
        message: "Unable to save check-in. Please try again.",
      };
    }
  } else {
    // Never pass user_id, id, or created_at: database DEFAULT auth.uid() and RLS enforce ownership.
    const { error: insertError } = await auth.supabase
      .from("habit_logs")
      .insert({
        habit_id: habit.id,
        log_date: dateCtx.todayIso,
        count: 1,
      });

    if (insertError) {
      // Handle concurrent duplicate check-in gracefully (unique constraint on habit_id, log_date)
      if (insertError.code === "23505") {
        const { data: existingAfterConflict } = await auth.supabase
          .from("habit_logs")
          .select("id, count")
          .eq("habit_id", habit.id)
          .eq("log_date", dateCtx.todayIso)
          .maybeSingle();

        if (!existingAfterConflict) {
          return {
            status: "error",
            message: "Unable to save check-in. Please try again.",
          };
        }

        const currentMetric =
          habit.frequency === "weekly"
            ? weekTotal + existingAfterConflict.count
            : existingAfterConflict.count;

        if (currentMetric < habit.target_count) {
          const { error: retryUpdateError } = await auth.supabase
            .from("habit_logs")
            .update({ count: existingAfterConflict.count + 1 })
            .eq("id", existingAfterConflict.id);

          if (retryUpdateError) {
            return {
              status: "error",
              message: "Unable to save check-in. Please try again.",
            };
          }
        }
      } else {
        return {
          status: "error",
          message: "Unable to save check-in. Please try again.",
        };
      }
    }
  }

  revalidatePath("/habits");

  return {
    status: "success",
    message: "Check-in saved.",
  };
}

export async function undoHabitCheckInAction(input: {
  habitId: string;
}): Promise<HabitActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to undo a check-in.",
    };
  }

  const parsed = undoHabitCheckInSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid undo request.",
    };
  }

  const { data: profile } = await auth.supabase
    .from("profiles")
    .select("timezone, week_starts_on")
    .eq("id", auth.user.id)
    .maybeSingle();

  const dateCtx = getHabitDateContext(
    profile?.timezone,
    profile?.week_starts_on
  );

  const { data: todayLog, error: logError } = await auth.supabase
    .from("habit_logs")
    .select("id, count")
    .eq("habit_id", parsed.data.habitId)
    .eq("log_date", dateCtx.todayIso)
    .maybeSingle();

  if (logError) {
    return {
      status: "error",
      message: "Unable to look up today's check-in. Please try again.",
    };
  }

  if (!todayLog) {
    return {
      status: "error",
      message: "No check-in found for today to undo.",
    };
  }

  if (todayLog.count > 1) {
    const { data: updated, error: updateError } = await auth.supabase
      .from("habit_logs")
      .update({ count: todayLog.count - 1 })
      .eq("id", todayLog.id)
      .select("id")
      .maybeSingle();

    if (updateError || !updated) {
      return {
        status: "error",
        message: "Unable to undo check-in. Please try again.",
      };
    }
  } else {
    const { data: deleted, error: deleteError } = await auth.supabase
      .from("habit_logs")
      .delete()
      .eq("id", todayLog.id)
      .select("id")
      .maybeSingle();

    if (deleteError || !deleted) {
      return {
        status: "error",
        message: "Unable to undo check-in. Please try again.",
      };
    }
  }

  revalidatePath("/habits");

  return {
    status: "success",
    message: "Check-in undone.",
  };
}
