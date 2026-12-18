import { cookies } from "next/headers";
import {
  type AiChatStore,
  handleAiChatRequest,
} from "@/lib/ai/chat-stream";
import { loadUserWorkspaceBriefing } from "@/lib/ai/context";
import { getGeminiModelName } from "@/lib/ai/errors";
import { getGeminiClient } from "@/lib/ai/gemini";
import { createClient } from "@/utils/supabase/server";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  return handleAiChatRequest(request, {
    async authenticate() {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error || !user) {
        return null;
      }

      const fallbackDisplayName =
        (typeof user.user_metadata?.full_name === "string" &&
          user.user_metadata.full_name.trim()) ||
        (typeof user.user_metadata?.name === "string" &&
          user.user_metadata.name.trim()) ||
        user.email?.split("@")[0] ||
        "Pilot";

      const store: AiChatStore = {
        async getConversation(conversationId, userId) {
          return supabase
            .from("ai_conversations")
            .select("id, title")
            .eq("id", conversationId)
            .eq("user_id", userId)
            .maybeSingle();
        },
        async createConversation(title) {
          return supabase
            .from("ai_conversations")
            .insert({ title })
            .select("id, title")
            .single();
        },
        async consumeDailyQuota() {
          return supabase.rpc("consume_ai_daily_quota");
        },
        async getRecentMessages(conversationId, userId, limit) {
          return supabase
            .from("ai_messages")
            .select("role, content")
            .eq("conversation_id", conversationId)
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(limit);
        },
        async insertUserMessage(conversationId, content) {
          const { error: insertError } = await supabase
            .from("ai_messages")
            .insert({
              conversation_id: conversationId,
              role: "user",
              content,
            });
          return { error: insertError };
        },
        async insertAssistantMessage({
          conversationId,
          content,
          model,
          promptTokens,
          completionTokens,
        }) {
          return supabase
            .from("ai_messages")
            .insert({
              conversation_id: conversationId,
              role: "assistant",
              content,
              model,
              prompt_tokens: promptTokens,
              completion_tokens: completionTokens,
            })
            .select("id")
            .single();
        },
      };

      return {
        user: {
          id: user.id,
          email: user.email,
          fallbackDisplayName,
        },
        store,
      };
    },

    async loadWorkspaceBriefing({ userId, fallbackDisplayName }) {
      return loadUserWorkspaceBriefing({
        supabase,
        userId,
        fallbackDisplayName,
      });
    },

    getModelName() {
      return getGeminiModelName();
    },

    async streamGemini({
      model,
      contents,
      systemInstruction,
      maxOutputTokens,
      abortSignal,
    }) {
      const client = getGeminiClient();
      return client.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
          maxOutputTokens,
          abortSignal,
        },
      });
    },
  });
}
