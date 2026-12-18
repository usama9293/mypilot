import type { DashboardBriefing } from "@/lib/dashboard/briefing";
import { mapGeminiError } from "@/lib/ai/errors";
import {
  buildAssistantSystemPrompt,
  buildGeminiHistoryContents,
  type GeminiContentMessage,
  MAX_AI_HISTORY_MESSAGES,
  type PromptHistoryMessage,
} from "@/lib/ai/prompt";
import {
  chatRequestSchema,
  deriveConversationTitle,
  extractAiFieldErrors,
} from "@/lib/validations/ai";

export const AI_CHAT_MAX_OUTPUT_TOKENS = 1024;
export const AI_CHAT_TIMEOUT_MS = 30_000;
const MAX_PERSISTED_ASSISTANT_CHARS = 16_000;

export type AiQuotaInfo = {
  used: number;
  limit: number;
  remaining: number;
  usageDate: string;
};

export type GeminiStreamChunk = {
  text?: string;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
};

export type AiChatRouteUser = {
  id: string;
  email?: string | null;
  fallbackDisplayName?: string | null;
};

export type AiChatStore = {
  getConversation: (
    conversationId: string,
    userId: string
  ) => Promise<{
    data: { id: string; title: string } | null;
    error: unknown;
  }>;
  createConversation: (
    title: string
  ) => Promise<{
    data: { id: string; title: string } | null;
    error: unknown;
  }>;
  consumeDailyQuota: () => Promise<{
    data: Array<{
      allowed: boolean;
      used_count: number;
      daily_limit: number;
      remaining_count: number;
      usage_date: string;
    }> | null;
    error: unknown;
  }>;
  getRecentMessages: (
    conversationId: string,
    userId: string,
    limit: number
  ) => Promise<{
    data: PromptHistoryMessage[] | null;
    error: unknown;
  }>;
  insertUserMessage: (
    conversationId: string,
    content: string
  ) => Promise<{ error: unknown }>;
  insertAssistantMessage: (input: {
    conversationId: string;
    content: string;
    model: string;
    promptTokens: number | null;
    completionTokens: number | null;
  }) => Promise<{
    data: { id: string } | null;
    error: unknown;
  }>;
};

export type AiChatHandlerDeps = {
  authenticate: () => Promise<{
    user: AiChatRouteUser;
    store: AiChatStore;
  } | null>;
  loadWorkspaceBriefing: (input: {
    userId: string;
    fallbackDisplayName?: string | null;
  }) => Promise<DashboardBriefing>;
  getModelName: () => string;
  streamGemini: (params: {
    model: string;
    contents: GeminiContentMessage[];
    systemInstruction: string;
    maxOutputTokens: number;
    abortSignal: AbortSignal;
  }) => Promise<AsyncIterable<GeminiStreamChunk>>;
  timeoutMs?: number;
};

export function formatSseEvent(
  event: "meta" | "chunk" | "done" | "error",
  payload: unknown
): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

function jsonError(
  body: Record<string, unknown>,
  status: number
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function sanitizeTokenCount(value: number | undefined): number | null {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 10_000_000
  ) {
    return value;
  }
  return null;
}

export async function handleAiChatRequest(
  request: Request,
  deps: AiChatHandlerDeps
): Promise<Response> {
  // 1. Authenticate user server-side
  let auth: Awaited<ReturnType<AiChatHandlerDeps["authenticate"]>>;
  try {
    auth = await deps.authenticate();
  } catch {
    return jsonError(
      { error: "Unable to verify authentication. Please try again." },
      500
    );
  }
  if (!auth) {
    return jsonError(
      { error: "You must be signed in to use MyPilot Assistant." },
      401
    );
  }

  const { user, store } = auth;

  // 2. Safely parse JSON and validate strictly with Zod
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError({ error: "Invalid JSON request body." }, 400);
  }

  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(
      {
        error: "Please review your message.",
        fieldErrors: extractAiFieldErrors(parsed.error.issues),
      },
      400
    );
  }

  const { message, conversationId: requestedConversationId } = parsed.data;

  // 3. If conversationId was provided, verify ownership BEFORE consuming quota
  let conversation: { id: string; title: string } | null = null;
  const isExistingConversation = Boolean(requestedConversationId);

  if (requestedConversationId) {
    const existingRes = await store.getConversation(
      requestedConversationId,
      user.id
    );
    if (existingRes.error) {
      return jsonError(
        { error: "Unable to load conversation. Please try again." },
        500
      );
    }
    if (!existingRes.data) {
      return jsonError({ error: "Conversation not found." }, 404);
    }
    conversation = existingRes.data;
  }

  // 4. Consume daily quota atomically (before creating any new conversation)
  const quotaRes = await store.consumeDailyQuota();
  const quotaRow = quotaRes.data?.[0];
  if (quotaRes.error || !quotaRow) {
    return jsonError(
      { error: "Unable to verify your daily AI quota. Please try again." },
      500
    );
  }

  const quota: AiQuotaInfo = {
    used: quotaRow.used_count,
    limit: quotaRow.daily_limit,
    remaining: quotaRow.remaining_count,
    usageDate: quotaRow.usage_date,
  };

  if (!quotaRow.allowed) {
    return jsonError(
      {
        error: "You have reached your daily AI message limit.",
        quota,
      },
      429
    );
  }

  // 5. Create new conversation if none was specified (safe: quota already passed)
  if (!conversation) {
    const derivedTitle = deriveConversationTitle(message);
    const createdRes = await store.createConversation(derivedTitle);
    if (createdRes.error || !createdRes.data) {
      return jsonError(
        { error: "Unable to start a new conversation. Please try again." },
        500
      );
    }
    conversation = createdRes.data;
  }

  // 6. Load recent history (if existing) and user's workspace context in parallel
  const [historyRes, briefing] = await Promise.all([
    isExistingConversation
      ? store.getRecentMessages(
          conversation.id,
          user.id,
          MAX_AI_HISTORY_MESSAGES
        )
      : Promise.resolve({ data: [] as PromptHistoryMessage[], error: null }),
    deps.loadWorkspaceBriefing({
      userId: user.id,
      fallbackDisplayName: user.fallbackDisplayName,
    }),
  ]);

  if (historyRes.error) {
    return jsonError(
      { error: "Unable to load conversation history. Please try again." },
      500
    );
  }

  // History rows are fetched newest-first for LIMIT 14; reverse to chronological order.
  const chronologicalHistory = [...(historyRes.data ?? [])].reverse();
  const systemInstruction = buildAssistantSystemPrompt(briefing);
  const contents = buildGeminiHistoryContents(chronologicalHistory, message);

  // 7. Persist the new user message exactly once
  const userMsgRes = await store.insertUserMessage(conversation.id, message);
  if (userMsgRes.error) {
    return jsonError(
      { error: "Unable to save your message. Please try again." },
      500
    );
  }

  // 8. Stream Gemini response via Server-Sent Events
  const model = deps.getModelName();
  const timeoutMs = deps.timeoutMs ?? AI_CHAT_TIMEOUT_MS;
  const activeConversation = conversation;
  const encoder = new TextEncoder();

  const abortController = new AbortController();
  let timedOut = false;
  let streamCancelled = false;

  const onRequestAbort = () => {
    streamCancelled = true;
    abortController.abort(new DOMException("Client disconnected", "AbortError"));
  };

  if (request.signal.aborted) {
    onRequestAbort();
  } else {
    request.signal.addEventListener("abort", onRequestAbort, { once: true });
  }

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    abortController.abort(
      new DOMException("AI generation timed out", "TimeoutError")
    );
  }, timeoutMs);

  const cleanup = () => {
    clearTimeout(timeoutHandle);
    request.signal.removeEventListener("abort", onRequestAbort);
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const safeEnqueue = (
        event: "meta" | "chunk" | "done" | "error",
        payload: unknown
      ) => {
        if (closed || streamCancelled) return;
        try {
          controller.enqueue(encoder.encode(formatSseEvent(event, payload)));
        } catch {
          streamCancelled = true;
        }
      };

      const safeClose = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream may already be cancelled/closed by client
        }
      };

      try {
        if (streamCancelled || abortController.signal.aborted) {
          return;
        }

        safeEnqueue("meta", {
          conversationId: activeConversation.id,
          conversationTitle: activeConversation.title,
          quota,
        });

        const geminiStream = await deps.streamGemini({
          model,
          contents,
          systemInstruction,
          maxOutputTokens: AI_CHAT_MAX_OUTPUT_TOKENS,
          abortSignal: abortController.signal,
        });

        let accumulatedText = "";
        let promptTokens: number | null = null;
        let completionTokens: number | null = null;

        for await (const chunk of geminiStream) {
          if (streamCancelled || abortController.signal.aborted) {
            break;
          }

          if (chunk.usageMetadata) {
            const p = sanitizeTokenCount(chunk.usageMetadata.promptTokenCount);
            const c = sanitizeTokenCount(
              chunk.usageMetadata.candidatesTokenCount
            );
            if (p !== null) promptTokens = p;
            if (c !== null) completionTokens = c;
          }

          if (typeof chunk.text === "string" && chunk.text.length > 0) {
            accumulatedText += chunk.text;
            safeEnqueue("chunk", { text: chunk.text });
          }
        }

        clearTimeout(timeoutHandle);

        if (timedOut) {
          const mapped = mapGeminiError(
            new DOMException("AI generation timed out", "TimeoutError")
          );
          safeEnqueue("error", { message: mapped.message });
          return;
        }

        if (streamCancelled || request.signal.aborted) {
          // Client disconnected mid-stream: never persist partial response
          return;
        }

        const finalText = accumulatedText.trim();
        if (finalText.length === 0) {
          safeEnqueue("error", {
            message:
              "The AI assistant returned an empty response. Please try again.",
          });
          return;
        }

        const persistedText =
          finalText.length > MAX_PERSISTED_ASSISTANT_CHARS
            ? finalText.slice(0, MAX_PERSISTED_ASSISTANT_CHARS)
            : finalText;

        const saveRes = await store.insertAssistantMessage({
          conversationId: activeConversation.id,
          content: persistedText,
          model,
          promptTokens,
          completionTokens,
        });

        if (saveRes.error || !saveRes.data) {
          safeEnqueue("error", {
            message:
              "Response generated, but it could not be saved to your conversation history.",
          });
          return;
        }

        safeEnqueue("done", {
          messageId: saveRes.data.id,
          usage: {
            promptTokens,
            completionTokens,
          },
        });
      } catch (err) {
        if (streamCancelled && !timedOut) {
          return;
        }
        const mapped = mapGeminiError(
          timedOut
            ? new DOMException("AI generation timed out", "TimeoutError")
            : err
        );
        safeEnqueue("error", { message: mapped.message });
      } finally {
        cleanup();
        safeClose();
      }
    },
    cancel() {
      streamCancelled = true;
      abortController.abort(new DOMException("Stream cancelled", "AbortError"));
      cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
