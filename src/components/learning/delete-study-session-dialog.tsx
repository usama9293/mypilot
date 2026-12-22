"use client";

import { useEffect } from "react";
import { formatStudyMinutes } from "@/lib/learning/progress";
import {
  DEFAULT_LEARNING_UNIT_LABEL,
  type LearningSessionRow,
} from "@/lib/validations/learning";

type DeleteStudySessionDialogProps = {
  session: LearningSessionRow;
  unitLabel?: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteStudySessionDialog({
  session,
  unitLabel = DEFAULT_LEARNING_UNIT_LABEL,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteStudySessionDialogProps) {
  const resolvedUnitLabel = unitLabel.trim() || DEFAULT_LEARNING_UNIT_LABEL;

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
      aria-labelledby="delete-study-session-title"
      aria-describedby="delete-study-session-description"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xl">
        <h2
          id="delete-study-session-title"
          className="text-lg font-semibold tracking-tight text-zinc-50"
        >
          Delete study session?
        </h2>
        <p
          id="delete-study-session-description"
          className="mt-2 text-sm leading-relaxed text-[#a7b0bc]"
        >
          Are you sure you want to delete the{" "}
          <span className="font-medium text-zinc-100">
            {formatStudyMinutes(session.minutes)}
          </span>{" "}
          session logged on{" "}
          <span className="font-medium text-zinc-100">
            {session.session_date}
          </span>
          ?
          {session.units_completed > 0
            ? ` This will subtract ${session.units_completed.toLocaleString("en-US")} ${resolvedUnitLabel} from your completed progress.`
            : ""}{" "}
          This action cannot be undone.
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
              "Delete session"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
