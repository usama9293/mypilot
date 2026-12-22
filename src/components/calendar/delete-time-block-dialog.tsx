"use client";

import { useEffect } from "react";
import {
  formatTimeBlockRange,
  type CalendarTimeBlockInput,
} from "@/lib/calendar/schedule";

type DeleteTimeBlockDialogProps = {
  block: CalendarTimeBlockInput;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteTimeBlockDialog({
  block,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteTimeBlockDialogProps) {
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
      aria-labelledby="delete-time-block-title"
      aria-describedby="delete-time-block-description"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xl">
        <h2
          id="delete-time-block-title"
          className="text-lg font-semibold tracking-tight text-zinc-50"
        >
          Delete time block?
        </h2>
        <p
          id="delete-time-block-description"
          className="mt-2 text-sm leading-relaxed text-[#a7b0bc]"
        >
          Are you sure you want to delete{" "}
          <span className="font-medium text-zinc-100">
            &ldquo;{block.title}&rdquo;
          </span>{" "}
          scheduled on{" "}
          <span className="font-medium text-zinc-100">{block.block_date}</span>{" "}
          ({formatTimeBlockRange(block.start_minutes, block.end_minutes)})? This
          action cannot be undone.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-65"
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
              "Delete block"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
