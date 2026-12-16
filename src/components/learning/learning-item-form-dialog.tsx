"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  createLearningItemAction,
  type LearningActionState,
  updateLearningItemAction,
} from "@/app/actions/learning";
import {
  DEFAULT_LEARNING_UNIT_LABEL,
  LEARNING_ITEM_TYPES,
  LEARNING_STATUS_LABELS,
  LEARNING_STATUSES,
  LEARNING_TYPE_LABELS,
  MAX_LEARNING_COMPLETED_UNITS,
  MAX_LEARNING_ITEM_NOTES_LENGTH,
  MAX_LEARNING_TITLE_LENGTH,
  MAX_LEARNING_TOTAL_UNITS,
  MAX_LEARNING_UNIT_LABEL_LENGTH,
  type LearningItemRow,
} from "@/lib/validations/learning";

const initialState: LearningActionState = {
  status: "idle",
};

type LearningItemFormDialogProps = {
  item: LearningItemRow | null;
  onClose: () => void;
  onSuccess: (message: string, itemId?: string) => void;
};

const INPUT_CLASS =
  "block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10";

export function LearningItemFormDialog({
  item,
  onClose,
  onSuccess,
}: LearningItemFormDialogProps) {
  const isEditing = item !== null;
  const action = isEditing
    ? updateLearningItemAction
    : createLearningItemAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ??
          (isEditing ? "Learning item updated." : "Learning item created."),
        state.itemId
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
      aria-labelledby="learning-item-dialog-title"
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
              id="learning-item-dialog-title"
              className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {isEditing ? "Edit learning item" : "New learning item"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {isEditing
                ? "Update item details, target date, or progress settings."
                : "Track a course, book, skill, or custom study goal."}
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
          {isEditing ? <input type="hidden" name="id" value={item.id} /> : null}

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              {state.message}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="learning-title"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Title <span className="text-red-500">*</span>
            </label>
            <input
              id="learning-title"
              name="title"
              type="text"
              required
              autoFocus
              maxLength={MAX_LEARNING_TITLE_LENGTH}
              defaultValue={item?.title ?? ""}
              disabled={isPending}
              placeholder="e.g., Designing Data-Intensive Applications"
              aria-invalid={Boolean(state.fieldErrors?.title)}
              aria-describedby={
                state.fieldErrors?.title ? "learning-title-error" : undefined
              }
              className={INPUT_CLASS}
            />
            {state.fieldErrors?.title ? (
              <p
                id="learning-title-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="learning-item-type"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Type <span className="text-red-500">*</span>
              </label>
              <select
                id="learning-item-type"
                name="item_type"
                defaultValue={item?.item_type ?? "course"}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.item_type)}
                aria-describedby={
                  state.fieldErrors?.item_type
                    ? "learning-item-type-error"
                    : undefined
                }
                className={INPUT_CLASS}
              >
                {LEARNING_ITEM_TYPES.map((itemType) => (
                  <option key={itemType} value={itemType}>
                    {LEARNING_TYPE_LABELS[itemType]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.item_type ? (
                <p
                  id="learning-item-type-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.item_type}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="learning-status"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Status
              </label>
              <select
                id="learning-status"
                name="status"
                defaultValue={item?.status ?? "planned"}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.status)}
                aria-describedby={
                  state.fieldErrors?.status
                    ? "learning-status-error"
                    : undefined
                }
                className={INPUT_CLASS}
              >
                {LEARNING_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {LEARNING_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.status ? (
                <p
                  id="learning-status-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.status}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="learning-unit-label"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Unit label
              </label>
              <input
                id="learning-unit-label"
                name="unit_label"
                type="text"
                maxLength={MAX_LEARNING_UNIT_LABEL_LENGTH}
                defaultValue={item?.unit_label ?? DEFAULT_LEARNING_UNIT_LABEL}
                disabled={isPending}
                placeholder="lessons, chapters, hours"
                aria-invalid={Boolean(state.fieldErrors?.unit_label)}
                aria-describedby={
                  state.fieldErrors?.unit_label
                    ? "learning-unit-label-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.unit_label ? (
                <p
                  id="learning-unit-label-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.unit_label}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="learning-total-units"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Total units{" "}
                <span className="font-normal text-zinc-400">(opt.)</span>
              </label>
              <input
                id="learning-total-units"
                name="total_units"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_LEARNING_TOTAL_UNITS}
                step={1}
                defaultValue={item?.total_units ?? ""}
                disabled={isPending}
                placeholder="e.g., 12"
                aria-invalid={Boolean(state.fieldErrors?.total_units)}
                aria-describedby={
                  state.fieldErrors?.total_units
                    ? "learning-total-units-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.total_units ? (
                <p
                  id="learning-total-units-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.total_units}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="learning-completed-units"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                {isEditing ? "Completed" : "Initial completed"}
              </label>
              <input
                id="learning-completed-units"
                name="completed_units"
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_LEARNING_COMPLETED_UNITS}
                step={1}
                defaultValue={item?.completed_units ?? 0}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.completed_units)}
                aria-describedby={
                  state.fieldErrors?.completed_units
                    ? "learning-completed-units-error"
                    : "learning-completed-units-hint"
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.completed_units ? (
                <p
                  id="learning-completed-units-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.completed_units}
                </p>
              ) : null}
            </div>
          </div>

          <p
            id="learning-completed-units-hint"
            className="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Study sessions automatically adjust completed units from this
            baseline.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="learning-target-date"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Target date{" "}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="learning-target-date"
                name="target_date"
                type="date"
                defaultValue={item?.target_date ?? ""}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.target_date)}
                aria-describedby={
                  state.fieldErrors?.target_date
                    ? "learning-target-date-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.target_date ? (
                <p
                  id="learning-target-date-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.target_date}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="learning-resource-url"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Resource URL{" "}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="learning-resource-url"
                name="resource_url"
                type="url"
                defaultValue={item?.resource_url ?? ""}
                disabled={isPending}
                placeholder="https://example.com/course"
                aria-invalid={Boolean(state.fieldErrors?.resource_url)}
                aria-describedby={
                  state.fieldErrors?.resource_url
                    ? "learning-resource-url-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.resource_url ? (
                <p
                  id="learning-resource-url-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {state.fieldErrors.resource_url}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="learning-notes"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Notes{" "}
              <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <textarea
              id="learning-notes"
              name="notes"
              rows={3}
              maxLength={MAX_LEARNING_ITEM_NOTES_LENGTH}
              defaultValue={item?.notes ?? ""}
              disabled={isPending}
              placeholder="Goals, syllabus highlights, or study plan…"
              aria-invalid={Boolean(state.fieldErrors?.notes)}
              aria-describedby={
                state.fieldErrors?.notes ? "learning-notes-error" : undefined
              }
              className={`${INPUT_CLASS} resize-y`}
            />
            {state.fieldErrors?.notes ? (
              <p
                id="learning-notes-error"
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
                  {isEditing ? "Saving…" : "Creating…"}
                </>
              ) : isEditing ? (
                "Save changes"
              ) : (
                "Create item"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
