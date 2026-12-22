"use client";

import { useEffect } from "react";
import type { LearningItemRow } from "@/lib/validations/learning";

type DeleteLearningItemDialogProps = {
  item: LearningItemRow;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteLearningItemDialog({
  item,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteLearningItemDialogProps) {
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
      aria-labelledby="delete-learning-item-title"
      aria-describedby="delete-learning-item-description"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xl">
        <h2
          id="delete-learning-item-title"
          className="text-lg font-semibold tracking-tight text-zinc-50"
        >
          Delete learning item?
        </h2>
        <p
          id="delete-learning-item-description"
          className="mt-2 text-sm leading-relaxed text-[#a7b0bc]"
        >
          Are you sure you want to permanently delete{" "}
          <span className="font-medium text-zinc-100">
            &ldquo;{item.title}&rdquo;
          </span>
          ? All study sessions logged under this item will also be deleted. This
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
              "Delete item"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
