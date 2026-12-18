import { z } from "zod";
import type { Tables } from "@/types/database";

export type AiConversationRow = Tables<"ai_conversations">;
export type AiMessageRow = Tables<"ai_messages">;
export type AiDailyUsageRow = Tables<"ai_daily_usage">;

export const DEFAULT_AI_CONVERSATION_TITLE = "New conversation";
export const MAX_AI_MESSAGE_LENGTH = 2000;
export const MAX_AI_CONVERSATION_TITLE_LENGTH = 120;
export const MAX_DERIVED_TITLE_LENGTH = 80;

export const chatRequestSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, "Message is required.")
      .max(
        MAX_AI_MESSAGE_LENGTH,
        `Message must be ${MAX_AI_MESSAGE_LENGTH.toLocaleString("en-US")} characters or fewer.`
      ),
    conversationId: z.uuid("Invalid conversation identifier.").optional(),
  })
  .strict();

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;

const conversationTitleSchema = z
  .string()
  .trim()
  .min(1, "Conversation title is required.")
  .max(
    MAX_AI_CONVERSATION_TITLE_LENGTH,
    `Title must be ${MAX_AI_CONVERSATION_TITLE_LENGTH} characters or fewer.`
  );

export const createConversationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .max(
        MAX_AI_CONVERSATION_TITLE_LENGTH,
        `Title must be ${MAX_AI_CONVERSATION_TITLE_LENGTH} characters or fewer.`
      )
      .transform((value) =>
        value.length === 0 ? DEFAULT_AI_CONVERSATION_TITLE : value
      )
      .optional()
      .default(DEFAULT_AI_CONVERSATION_TITLE),
  })
  .strict();

export const renameConversationSchema = z
  .object({
    id: z.uuid("Invalid conversation identifier."),
    title: conversationTitleSchema,
  })
  .strict();

export const deleteConversationSchema = z
  .object({
    id: z.uuid("Invalid conversation identifier."),
  })
  .strict();

export function deriveConversationTitle(message: string): string {
  const normalized = message.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) {
    return DEFAULT_AI_CONVERSATION_TITLE;
  }

  if (normalized.length <= MAX_DERIVED_TITLE_LENGTH) {
    return normalized;
  }

  const maxBodyLength = MAX_DERIVED_TITLE_LENGTH - 3; // Reserve space for "..."
  const sliced = normalized.slice(0, maxBodyLength);
  const lastSpace = sliced.lastIndexOf(" ");

  const body =
    lastSpace >= Math.floor(maxBodyLength * 0.6)
      ? sliced.slice(0, lastSpace).trimEnd()
      : sliced.trimEnd();

  return `${body}...`;
}

export function extractAiFieldErrors(
  issues: z.ZodIssue[]
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    } else if (issue.code === "unrecognized_keys" && !fieldErrors._form) {
      fieldErrors._form = "Unexpected fields in request payload.";
    }
  }

  return fieldErrors;
}
