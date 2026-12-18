"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  createConversationSchema,
  deleteConversationSchema,
  extractAiFieldErrors,
  renameConversationSchema,
} from "@/lib/validations/ai";
import { createClient } from "@/utils/supabase/server";

export type AiActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  conversationId?: string;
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

export async function createConversationAction(input?: {
  title?: string;
}): Promise<AiActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to start a conversation.",
    };
  }

  const parsed = createConversationSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the conversation title.",
      fieldErrors: extractAiFieldErrors(parsed.error.issues),
    };
  }

  // Never pass id, user_id, created_at, or updated_at:
  // database defaults (auth.uid(), gen_random_uuid(), now()), column grants, and RLS enforce ownership.
  const { data, error } = await auth.supabase
    .from("ai_conversations")
    .insert({
      title: parsed.data.title,
    })
    .select("id")
    .single();

  if (error || !data) {
    return {
      status: "error",
      message: "Unable to create conversation. Please try again.",
    };
  }

  revalidatePath("/assistant");

  return {
    status: "success",
    message: "Conversation created.",
    conversationId: data.id,
  };
}

export async function renameConversationAction(input: {
  id: string;
  title: string;
}): Promise<AiActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to rename conversations.",
    };
  }

  const parsed = renameConversationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractAiFieldErrors(parsed.error.issues),
    };
  }

  const { id, title } = parsed.data;

  // Rename only the title column, explicitly scoped to the authenticated user alongside RLS.
  const { data, error } = await auth.supabase
    .from("ai_conversations")
    .update({ title })
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to rename conversation. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Conversation not found or you do not have permission to rename it.",
    };
  }

  revalidatePath("/assistant");

  return {
    status: "success",
    message: "Conversation renamed.",
    conversationId: data.id,
  };
}

export async function deleteConversationAction(input: {
  id: string;
}): Promise<AiActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete conversations.",
    };
  }

  const parsed = deleteConversationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  // Delete only the authenticated user's conversation; database ON DELETE CASCADE removes its messages.
  const { data, error } = await auth.supabase
    .from("ai_conversations")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to delete conversation. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Conversation not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/assistant");

  return {
    status: "success",
    message: "Conversation deleted.",
  };
}
