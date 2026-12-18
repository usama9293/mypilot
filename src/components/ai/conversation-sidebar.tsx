"use client";

import Link from "next/link";
import { useState } from "react";
import { MAX_AI_CONVERSATION_TITLE_LENGTH } from "@/lib/validations/ai";

export type ConversationSummary = {
  id: string;
  title: string;
  updated_at: string;
};

type ConversationSidebarProps = {
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  isBusy: boolean;
  onNewConversation: () => void;
  onRenameConversation: (id: string, title: string) => Promise<boolean>;
  onRequestDelete: (conversation: ConversationSummary) => void;
  onSelectConversation?: () => void;
};

export function ConversationSidebar({
  conversations,
  activeConversationId,
  isBusy,
  onNewConversation,
  onRenameConversation,
  onRequestDelete,
  onSelectConversation,
}: ConversationSidebarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [isSavingRename, setIsSavingRename] = useState(false);

  const startRename = (conversation: ConversationSummary) => {
    setRenamingId(conversation.id);
    setRenameValue(conversation.title);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue("");
  };

  const submitRename = async (id: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      cancelRename();
      return;
    }
    setIsSavingRename(true);
    const ok = await onRenameConversation(id, trimmed);
    setIsSavingRename(false);
    if (ok) {
      cancelRename();
    }
  };

  return (
    <aside
      aria-label="Conversations"
      className="flex h-full flex-col rounded-2xl border border-zinc-800 bg-[#14161b] p-4 shadow-xs"
    >
      <button
        type="button"
        onClick={() => {
          onNewConversation();
          onSelectConversation?.();
        }}
        disabled={isBusy}
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 px-3.5 text-sm font-medium text-zinc-950 shadow-xs transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
        </svg>
        New conversation
      </button>

      <div className="mt-4 flex-1 overflow-y-auto">
        <p className="px-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Recent
        </p>

        {conversations.length === 0 ? (
          <p className="mt-3 px-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Your conversations will appear here once you send a message or start
            a new thread.
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {conversations.map((conversation) => {
              const isActive = conversation.id === activeConversationId;
              const isRenaming = renamingId === conversation.id;

              if (isRenaming) {
                return (
                  <li key={conversation.id} className="px-1 py-1">
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void submitRename(conversation.id);
                      }}
                      className="space-y-1.5"
                    >
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(event) => setRenameValue(event.target.value)}
                        maxLength={MAX_AI_CONVERSATION_TITLE_LENGTH}
                        disabled={isSavingRename}
                        autoFocus
                        aria-label="Conversation title"
                        className="block w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={cancelRename}
                          disabled={isSavingRename}
                          className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingRename}
                          className="rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  </li>
                );
              }

              return (
                <li
                  key={conversation.id}
                  className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 transition-colors ${
                    isActive
                      ? "bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50"
                      : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
                  }`}
                >
                  <Link
                    href={`/assistant?c=${conversation.id}`}
                    onClick={onSelectConversation}
                    aria-current={isActive ? "page" : undefined}
                    className="min-w-0 flex-1 truncate py-0.5 text-xs font-medium"
                    title={conversation.title}
                  >
                    {conversation.title}
                  </Link>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => startRename(conversation)}
                      disabled={isBusy}
                      aria-label={`Rename ${conversation.title}`}
                      title="Rename"
                      className="rounded-md p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                    >
                      <svg
                        viewBox="0 0 16 16"
                        fill="currentColor"
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      >
                        <path d="M13.488 2.513a1.75 1.75 0 0 0-2.475 0L6.75 6.774a2.75 2.75 0 0 0-.596.892l-.848 2.047a.75.75 0 0 0 .98.98l2.047-.848a2.75 2.75 0 0 0 .892-.596l4.261-4.262a1.75 1.75 0 0 0 0-2.474Z" />
                        <path d="M4.75 3.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h6.5c.69 0 1.25-.56 1.25-1.25V9a.75.75 0 0 1 1.5 0v2.25A2.75 2.75 0 0 1 11.25 14h-6.5A2.75 2.75 0 0 1 2 11.25v-6.5A2.75 2.75 0 0 1 4.75 2H7a.75.75 0 0 1 0 1.5H4.75Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(conversation)}
                      disabled={isBusy}
                      aria-label={`Delete ${conversation.title}`}
                      title="Delete"
                      className="rounded-md p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      <svg
                        viewBox="0 0 16 16"
                        fill="currentColor"
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M5 3.25V4H2.75a.75.75 0 0 0 0 1.5h.3l.815 8.15A1.5 1.5 0 0 0 5.357 15h5.285a1.5 1.5 0 0 0 1.493-1.35l.815-8.15h.3a.75.75 0 0 0 0-1.5H11v-.75A2.25 2.25 0 0 0 8.75 1h-1.5A2.25 2.25 0 0 0 5 3.25Zm2.25-.75a.75.75 0 0 0-.75.75V4h3v-.75a.75.75 0 0 0-.75-.75h-1.5ZM6.05 6a.75.75 0 0 1 .787.713l.275 5.5a.75.75 0 0 1-1.498.075l-.275-5.5A.75.75 0 0 1 6.05 6Zm3.9 0a.75.75 0 0 1 .712.787l-.275 5.5a.75.75 0 0 1-1.498-.075l.275-5.5a.75.75 0 0 1 .786-.711Z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
