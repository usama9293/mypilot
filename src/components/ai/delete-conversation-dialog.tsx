"use client";

import { useEffect } from "react";
import type { AiConversationRow } from "@/lib/validations/ai";

type DeleteConversationDialogProps = {
  conversation: Pick<AiConversationRow, "id" | "title">;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteConversationDialog({
  conversation,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteConversationDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-conversation-title"
      aria-describedby="delete-conversation-description"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <h2
          id="delete-conversation-title"
          className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
        >
          Delete conversation?
        </h2>
        <p
          id="delete-conversation-description"
          className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
        >
          Are you sure you want to permanently delete{" "}
          <span className="font-medium text-zinc-950 dark:text-zinc-100">
            &ldquo;{conversation.title}&rdquo;
          </span>
          ? All messages in this conversation will be deleted. This action
          cannot be undone.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-65 dark:bg-red-600 dark:hover:bg-red-500"
          >
            {isDeleting ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                />
                Deleting…
              </>
            ) : (
              "Delete conversation"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
