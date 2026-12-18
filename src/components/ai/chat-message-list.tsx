"use client";

import { useEffect, useRef } from "react";
import { AI_STARTER_PROMPTS } from "@/lib/ai/sse-client";

export type ChatMessageItem = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
};

type ChatMessageListProps = {
  messages: ChatMessageItem[];
  streamingText: string;
  isStreaming: boolean;
  onSelectStarterPrompt: (prompt: string) => void;
};

export function ChatMessageList({
  messages,
  streamingText,
  isStreaming,
  onSelectStarterPrompt,
}: ChatMessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, streamingText, isStreaming]);

  if (messages.length === 0 && !isStreaming) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-sm font-semibold text-zinc-950 shadow-xs">
          AI
        </div>
        <h3 className="mt-4 text-lg font-semibold tracking-tight text-zinc-50">
          How can I help today?
        </h3>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-400">
          Ask about your tasks, habits, monthly finances, or learning progress.
          Responses are read-only and grounded in your personal workspace.
        </p>

        <div className="mt-6 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
          {AI_STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectStarterPrompt(prompt)}
              className="rounded-xl border border-zinc-800 bg-[#1b1e24] px-4 py-3.5 text-left text-xs leading-relaxed text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-[#21252d]"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="log"
      aria-live="polite"
      aria-label="Chat messages"
      className="flex-1 overflow-y-auto px-4 py-6 sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        {messages.map((message) => {
          const isUser = message.role === "user";
          return (
            <div
              key={message.id}
              className={`flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              <div
                className={
                  isUser
                    ? "max-w-[85%] rounded-2xl rounded-br-md bg-zinc-100 px-4 py-3 text-sm leading-relaxed text-zinc-950 shadow-xs sm:max-w-[75%]"
                    : "max-w-[90%] rounded-2xl rounded-bl-md border border-zinc-800 bg-[#1b1e24] px-4 py-3 text-sm leading-relaxed text-zinc-100 sm:max-w-[80%]"
                }
              >
                <p className="whitespace-pre-wrap break-words">
                  {message.content}
                </p>
              </div>
            </div>
          );
        })}

        {isStreaming ? (
          <div className="flex justify-start">
            <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-zinc-800 bg-[#1b1e24] px-4 py-3 text-sm leading-relaxed text-zinc-100 sm:max-w-[80%]">
              {streamingText.length > 0 ? (
                <p className="whitespace-pre-wrap break-words">
                  {streamingText}
                  <span
                    aria-hidden="true"
                    className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-zinc-400 align-middle"
                  />
                </p>
              ) : (
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                  Thinking…
                </div>
              )}
            </div>
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
