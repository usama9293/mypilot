"use client";

import type { KeyboardEvent } from "react";
import { MAX_AI_MESSAGE_LENGTH } from "@/lib/validations/ai";

type ChatComposerProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isStreaming: boolean;
  isQuotaExhausted: boolean;
};

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  isQuotaExhausted,
}: ChatComposerProps) {
  const trimmedLength = value.trim().length;
  const isOverLimit = value.length > MAX_AI_MESSAGE_LENGTH;
  const isDisabled = isStreaming || isQuotaExhausted;
  const canSend = !isDisabled && trimmedLength > 0 && !isOverLimit;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) {
          onSubmit();
        }
      }}
      className="border-t border-zinc-800/90 bg-[#14161b] px-4 py-4 sm:px-6"
    >
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-end gap-2.5">
          <div className="min-w-0 flex-1">
            <label htmlFor="ai-chat-input" className="sr-only">
              Message MyPilot Assistant
            </label>
            <textarea
              id="ai-chat-input"
              rows={2}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isDisabled}
              maxLength={MAX_AI_MESSAGE_LENGTH}
              placeholder={
                isQuotaExhausted
                  ? "Daily AI message limit reached. Resets tomorrow."
                  : isStreaming
                    ? "Waiting for assistant response…"
                    : "Ask about your tasks, habits, finances, or learning…"
              }
              className="block max-h-40 w-full resize-none rounded-xl border border-zinc-800 bg-[#0b0c0f] px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 transition-colors focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-100/10 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-[#1b1e24] px-4 text-sm font-medium text-zinc-100 transition-colors hover:bg-[#21252d]"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-4 text-sm font-medium text-zinc-950 shadow-xs transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
          <span>
            Read-only assistant · Enter to send · Shift+Enter for new line
          </span>
          <span
            className={
              isOverLimit ? "font-medium text-red-400" : "tabular-nums"
            }
          >
            {value.length.toLocaleString("en-US")} /{" "}
            {MAX_AI_MESSAGE_LENGTH.toLocaleString("en-US")}
          </span>
        </div>
      </div>
    </form>
  );
}
