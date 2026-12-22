"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  type CalendarActionState,
  executeCreateTimeBlock,
  executeDeleteTimeBlock,
  executeUpdateTimeBlock,
  type TimeBlockActionDeps,
} from "@/lib/calendar/time-block-actions";
import { createClient } from "@/utils/supabase/server";

export type { CalendarActionState };

function extractFormInput(formData: FormData): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    // Ignore Next.js internal Server Action metadata keys
    if (key.startsWith("$ACTION_")) {
      continue;
    }
    input[key] = typeof value === "string" ? value : "";
  }
  return input;
}

async function createSupabaseTimeBlockDeps(): Promise<TimeBlockActionDeps> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  return {
    authenticate: async () => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error || !user) {
        return null;
      }

      return { userId: user.id };
    },

    insertTimeBlock: async (userId, payload) => {
      // Never pass id, user_id, created_at, or updated_at:
      // database defaults (auth.uid(), gen_random_uuid(), now()), column grants, and RLS enforce ownership.
      const { data, error } = await supabase
        .from("planner_time_blocks")
        .insert({
          title: payload.title,
          block_date: payload.block_date,
          start_minutes: payload.start_minutes,
          end_minutes: payload.end_minutes,
          category: payload.category,
          notes: payload.notes,
        })
        .select("id, user_id")
        .single();

      if (error || !data || data.user_id !== userId) {
        return { error: error ?? new Error("Insert verification failed") };
      }

      return { id: data.id };
    },

    updateTimeBlock: async (userId, id, payload) => {
      const { data, error } = await supabase
        .from("planner_time_blocks")
        .update({
          title: payload.title,
          block_date: payload.block_date,
          start_minutes: payload.start_minutes,
          end_minutes: payload.end_minutes,
          category: payload.category,
          notes: payload.notes,
        })
        .eq("id", id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (error) {
        return { error };
      }

      if (!data) {
        return { notFound: true };
      }

      return { id: data.id };
    },

    deleteTimeBlock: async (userId, id) => {
      const { data, error } = await supabase
        .from("planner_time_blocks")
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (error) {
        return { error };
      }

      if (!data) {
        return { notFound: true };
      }

      return { id: data.id };
    },

    revalidateCalendar: () => {
      revalidatePath("/calendar");
    },
  };
}

export async function createTimeBlockAction(
  _prevState: CalendarActionState,
  formData: FormData
): Promise<CalendarActionState> {
  const raw = extractFormInput(formData);
  if (typeof raw.category === "string" && raw.category.trim() === "") {
    raw.category = "focus";
  }

  const deps = await createSupabaseTimeBlockDeps();
  return executeCreateTimeBlock(raw, deps);
}

export async function updateTimeBlockAction(
  _prevState: CalendarActionState,
  formData: FormData
): Promise<CalendarActionState> {
  const raw = extractFormInput(formData);
  const deps = await createSupabaseTimeBlockDeps();
  return executeUpdateTimeBlock(raw, deps);
}

export async function deleteTimeBlockAction(input: {
  id: string;
}): Promise<CalendarActionState> {
  const deps = await createSupabaseTimeBlockDeps();
  return executeDeleteTimeBlock(input, deps);
}
