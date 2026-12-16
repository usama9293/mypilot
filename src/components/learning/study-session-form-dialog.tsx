"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  createStudySessionAction,
  type LearningActionState,
  updateStudySessionAction,
} from "@/app/actions/learning";
import {
  DEFAULT_LEARNING_UNIT_LABEL,
  MAX_LEARNING_SESSION_MINUTES,
  MAX_LEARNING_SESSION_NOTES_LENGTH,
  MAX_LEARNING_SESSION_UNITS,
  type LearningSessionRow,
} from "@/lib/validations/learning";

const initialState: LearningActionState = {
  status: "idle",
};

type StudySessionFormDialogProps = {
  learningItemId: string;
  unitLabel?: string;
  defaultSessionDate: string;
  session: LearningSessionRow | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

const INPUT_CLASS =
  "block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10";

export function StudySessionFormDialog({
  learningItemId,
  unitLabel = DEFAULT_LEARNING_UNIT_LABEL,
  defaultSessionDate,
  session,
  onClose,
  onSuccess,
}: StudySessionFormDialogProps) {
  const isEditing = session !== null;
  const action = isEditing
    ? updateStudySessionAction
    : createStudySessionAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);
  const resolvedUnitLabel = unitLabel.trim() || DEFAULT_LEARNING_UNIT_LABEL;

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ??
          (isEditing ? "Study session updated." : "Study session logged.")
      );
      onClose();
    }
  }, [state, isEditing, onClose, onSuccess]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPending) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPending, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="study-session-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="study-session-dialog-title"
              className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {isEditing ? "Edit study session" : "Log study session"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {isEditing
                ? "Adjust session date, duration, units completed, or notes."
                : "Record time spent and units completed during this session."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>

        <form action={formAction} noValidate className="mt-6 space-y-4">
          {isEditing ? (
            <input type="hidden" name="id" value={session.id} />
          ) : (
            <input
              type="hidden"
              name="learning_item_id"
              value={learningItemId}
            />
          )}

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              {state.message}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="session-date"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Session date <span className="text-red-500">*</span>
              </label>
              <input
                id="session-date"
                name="session_date"
                type="date"
                required
                defaultValue={session?.session_date ?? defaultSessionDate}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.session_date)}
                aria-describedby={
                  state.fieldErrors?.session_date
                    ? "session-date-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.session_date ? (
                <p
                  id="session-date-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.session_date}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="session-minutes"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Duration (minutes) <span className="text-red-500">*</span>
              </label>
              <input
                id="session-minutes"
                name="minutes"
                type="number"
                inputMode="numeric"
                required
                autoFocus
                min={1}
                max={MAX_LEARNING_SESSION_MINUTES}
                step={1}
                defaultValue={session?.minutes ?? 30}
                disabled={isPending}
                placeholder="e.g., 45"
                aria-invalid={Boolean(state.fieldErrors?.minutes)}
                aria-describedby={
                  state.fieldErrors?.minutes
                    ? "session-minutes-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.minutes ? (
                <p
                  id="session-minutes-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.minutes}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="session-units-completed"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Units completed ({resolvedUnitLabel})
            </label>
            <input
              id="session-units-completed"
              name="units_completed"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_LEARNING_SESSION_UNITS}
              step={1}
              defaultValue={session?.units_completed ?? 0}
              disabled={isPending}
              aria-invalid={Boolean(state.fieldErrors?.units_completed)}
              aria-describedby={
                state.fieldErrors?.units_completed
                  ? "session-units-completed-error"
                  : "session-units-completed-hint"
              }
              className={INPUT_CLASS}
            />
            {state.fieldErrors?.units_completed ? (
              <p
                id="session-units-completed-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.units_completed}
              </p>
            ) : (
              <p
                id="session-units-completed-hint"
                className="text-xs text-zinc-500 dark:text-zinc-400"
              >
                Enter the number of {resolvedUnitLabel} completed in this
                session (0 if you reviewed without finishing a unit).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="session-notes"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Notes{" "}
              <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <textarea
              id="session-notes"
              name="notes"
              rows={3}
              maxLength={MAX_LEARNING_SESSION_NOTES_LENGTH}
              defaultValue={session?.notes ?? ""}
              disabled={isPending}
              placeholder="Key takeaways, questions, or next steps…"
              aria-invalid={Boolean(state.fieldErrors?.notes)}
              aria-describedby={
                state.fieldErrors?.notes ? "session-notes-error" : undefined
              }
              className={`${INPUT_CLASS} resize-y`}
            />
            {state.fieldErrors?.notes ? (
              <p
                id="session-notes-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.notes}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-65 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {isPending ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                  {isEditing ? "Saving…" : "Logging…"}
                </>
              ) : isEditing ? (
                "Save changes"
              ) : (
                "Log session"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
