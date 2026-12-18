import type { AiQuotaInfo } from "@/lib/ai/chat-stream";

export type AiSseMetaEvent = {
  event: "meta";
  data: {
    conversationId: string;
    conversationTitle: string;
    quota: AiQuotaInfo;
  };
};

export type AiSseChunkEvent = {
  event: "chunk";
  data: {
    text: string;
  };
};

export type AiSseDoneEvent = {
  event: "done";
  data: {
    messageId: string;
    usage: {
      promptTokens: number | null;
      completionTokens: number | null;
    };
  };
};

export type AiSseErrorEvent = {
  event: "error";
  data: {
    message: string;
  };
};

export type AiSseEvent =
  | AiSseMetaEvent
  | AiSseChunkEvent
  | AiSseDoneEvent
  | AiSseErrorEvent;

export const AI_STARTER_PROMPTS = [
  "Summarize my day across tasks, habits, finance, and learning.",
  "What tasks are overdue or due today, and what should I tackle first?",
  "How is my monthly cash flow looking so far?",
  "Help me plan my study sessions for this week.",
] as const;

function parseSingleSseBlock(block: string): AiSseEvent | null {
  const lines = block.split("\n");
  let eventName = "";
  const dataLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.length === 0 || line.startsWith(":")) {
      continue;
    }
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      const val = line.slice("data:".length);
      dataLines.push(val.startsWith(" ") ? val.slice(1) : val);
    }
  }

  if (!eventName || dataLines.length === 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(dataLines.join("\n"));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const record = parsed as Record<string, unknown>;

  if (
    eventName === "meta" &&
    typeof record.conversationId === "string" &&
    typeof record.conversationTitle === "string" &&
    record.quota &&
    typeof record.quota === "object"
  ) {
    return {
      event: "meta",
      data: {
        conversationId: record.conversationId,
        conversationTitle: record.conversationTitle,
        quota: record.quota as AiQuotaInfo,
      },
    };
  }

  if (eventName === "chunk" && typeof record.text === "string") {
    return {
      event: "chunk",
      data: { text: record.text },
    };
  }

  if (eventName === "done" && typeof record.messageId === "string") {
    const usage =
      record.usage && typeof record.usage === "object"
        ? (record.usage as {
            promptTokens?: unknown;
            completionTokens?: unknown;
          })
        : {};
    return {
      event: "done",
      data: {
        messageId: record.messageId,
        usage: {
          promptTokens:
            typeof usage.promptTokens === "number" ? usage.promptTokens : null,
          completionTokens:
            typeof usage.completionTokens === "number"
              ? usage.completionTokens
              : null,
        },
      },
    };
  }

  if (eventName === "error" && typeof record.message === "string") {
    return {
      event: "error",
      data: { message: record.message },
    };
  }

  return null;
}

/**
 * Incrementally parses SSE event blocks from a text buffer, returning complete
 * typed events and any incomplete trailing fragment to keep for the next read.
 */
export function parseSseBuffer(buffer: string): {
  events: AiSseEvent[];
  remaining: string;
} {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const remaining = blocks.pop() ?? "";
  const events: AiSseEvent[] = [];

  for (const block of blocks) {
    if (block.trim().length === 0) {
      continue;
    }
    const parsed = parseSingleSseBlock(block);
    if (parsed) {
      events.push(parsed);
    }
  }

  return { events, remaining };
}

/**
 * Reads a `ReadableStreamDefaultReader<Uint8Array>` from `POST /api/ai/chat`
 * and invokes `onEvent` for each parsed SSE event in arrival order.
 */
export async function readAiChatSseStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onEvent: (event: AiSseEvent) => void
): Promise<void> {
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const { events, remaining } = parseSseBuffer(buffer);
    buffer = remaining;

    for (const event of events) {
      onEvent(event);
    }
  }

  const tail = decoder.decode();
  if (tail) {
    buffer += tail;
  }

  if (buffer.trim().length > 0) {
    const { events } = parseSseBuffer(`${buffer}\n\n`);
    for (const event of events) {
      onEvent(event);
    }
  }
}
