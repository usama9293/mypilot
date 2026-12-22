"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  type CalendarActionState,
  createTimeBlockAction,
  updateTimeBlockAction,
} from "@/app/actions/calendar";
import type { CalendarTimeBlockInput } from "@/lib/calendar/schedule";
import {
  MAX_TIME_BLOCK_NOTES_LENGTH,
  MAX_TIME_BLOCK_TITLE_LENGTH,
  TIME_BLOCK_CATEGORIES,
  TIME_BLOCK_CATEGORY_LABELS,
} from "@/lib/validations/calendar";

const initialState: CalendarActionState = {
  status: "idle",
};

const START_HOURS = Array.from({ length: 24 }, (_, i) => i); // 00..23
const END_HOURS = Array.from({ length: 25 }, (_, i) => i); // 00..24
const MINUTES = Array.from({ length: 60 }, (_, i) => i); // 00..59

const INPUT_CLASS =
  "block w-full rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-[#a7b0bc]/70 transition-colors focus:border-zinc-300 focus:outline-none focus:ring-2 focus:ring-zinc-100/10 disabled:cursor-not-allowed disabled:opacity-60";

type TimeBlockFormDialogProps = {
  block: CalendarTimeBlockInput | null;
  defaultDateIso: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

export function TimeBlockFormDialog({
  block,
  defaultDateIso,
  onClose,
  onSuccess,
}: TimeBlockFormDialogProps) {
  const isEditing = block !== null;
  const action = isEditing ? updateTimeBlockAction : createTimeBlockAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  const initialStart = block?.start_minutes ?? 540; // 09:00
  const initialEnd = block?.end_minutes ?? 600; // 10:00

  const [startHour, setStartHour] = useState(Math.floor(initialStart / 60));
  const [startMinute, setStartMinute] = useState(initialStart % 60);
  const [endHour, setEndHour] = useState(Math.floor(initialEnd / 60));
  const [endMinute, setEndMinute] = useState(
    initialEnd === 1440 ? 0 : initialEnd % 60
  );

  const startMinutes = startHour * 60 + startMinute;
  const endMinutes = endHour === 24 ? 1440 : endHour * 60 + endMinute;

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ??
          (isEditing ? "Time block updated." : "Time block created.")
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
      aria-labelledby="time-block-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="time-block-dialog-title"
              className="text-lg font-semibold tracking-tight text-zinc-50"
            >
              {isEditing ? "Edit time block" : "New time block"}
            </h2>
            <p className="mt-1 text-sm text-[#a7b0bc]">
              {isEditing
                ? "Update the title, date, wall-clock time window, category, or notes."
                : "Reserve a local wall-clock time window on your calendar."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[#a7b0bc] transition-colors hover:bg-[#1b1e24] hover:text-zinc-100 disabled:opacity-50"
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
            <input type="hidden" name="id" value={block.id} />
          ) : null}
          <input type="hidden" name="start_minutes" value={startMinutes} />
          <input type="hidden" name="end_minutes" value={endMinutes} />

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-200"
            >
              {state.message}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="time-block-title"
              className="block text-sm font-medium text-zinc-200"
            >
              Title <span className="text-red-400">*</span>
            </label>
            <input
              id="time-block-title"
              name="title"
              type="text"
              required
              autoFocus
              maxLength={MAX_TIME_BLOCK_TITLE_LENGTH}
              defaultValue={block?.title ?? ""}
              disabled={isPending}
              placeholder="e.g., Deep work on API design"
              aria-invalid={Boolean(state.fieldErrors?.title)}
              aria-describedby={
                state.fieldErrors?.title ? "time-block-title-error" : undefined
              }
              className={INPUT_CLASS}
            />
            {state.fieldErrors?.title ? (
              <p
                id="time-block-title-error"
                className="text-xs text-red-400"
              >
                {state.fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="time-block-date"
                className="block text-sm font-medium text-zinc-200"
              >
                Date <span className="text-red-400">*</span>
              </label>
              <input
                id="time-block-date"
                name="block_date"
                type="date"
                required
                defaultValue={block?.block_date ?? defaultDateIso}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.block_date)}
                aria-describedby={
                  state.fieldErrors?.block_date
                    ? "time-block-date-error"
                    : undefined
                }
                className={INPUT_CLASS}
              />
              {state.fieldErrors?.block_date ? (
                <p
                  id="time-block-date-error"
                  className="text-xs text-red-400"
                >
                  {state.fieldErrors.block_date}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="time-block-category"
                className="block text-sm font-medium text-zinc-200"
              >
                Category <span className="text-red-400">*</span>
              </label>
              <select
                id="time-block-category"
                name="category"
                defaultValue={block?.category ?? "focus"}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.category)}
                aria-describedby={
                  state.fieldErrors?.category
                    ? "time-block-category-error"
                    : undefined
                }
                className={INPUT_CLASS}
              >
                {TIME_BLOCK_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {TIME_BLOCK_CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.category ? (
                <p
                  id="time-block-category-error"
                  className="text-xs text-red-400"
                >
                  {state.fieldErrors.category}
                </p>
              ) : null}
            </div>
          </div>

          {/* Wall-clock start and end time (00:00 to 24:00) */}
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="space-y-1.5">
              <legend className="block text-sm font-medium text-zinc-200">
                Start time <span className="text-red-400">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Start hour"
                  value={startHour}
                  disabled={isPending}
                  onChange={(event) => setStartHour(Number(event.target.value))}
                  className={INPUT_CLASS}
                >
                  {START_HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                      {padTwo(hour)} h
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Start minute"
                  value={startMinute}
                  disabled={isPending}
                  onChange={(event) =>
                    setStartMinute(Number(event.target.value))
                  }
                  className={INPUT_CLASS}
                >
                  {MINUTES.map((minute) => (
                    <option key={minute} value={minute}>
                      {padTwo(minute)} m
                    </option>
                  ))}
                </select>
              </div>
              {state.fieldErrors?.start_minutes ? (
                <p className="text-xs text-red-400">
                  {state.fieldErrors.start_minutes}
                </p>
              ) : null}
            </fieldset>

            <fieldset className="space-y-1.5">
              <legend className="block text-sm font-medium text-zinc-200">
                End time <span className="text-red-400">*</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="End hour"
                  value={endHour}
                  disabled={isPending}
                  onChange={(event) => {
                    const nextHour = Number(event.target.value);
                    setEndHour(nextHour);
                    if (nextHour === 24) {
                      setEndMinute(0);
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  {END_HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                      {padTwo(hour)} h
                    </option>
                  ))}
                </select>
                <select
                  aria-label="End minute"
                  value={endHour === 24 ? 0 : endMinute}
                  disabled={isPending || endHour === 24}
                  onChange={(event) => setEndMinute(Number(event.target.value))}
                  className={INPUT_CLASS}
                >
                  {MINUTES.map((minute) => (
                    <option key={minute} value={minute}>
                      {padTwo(minute)} m
                    </option>
                  ))}
                </select>
              </div>
              {state.fieldErrors?.end_minutes ? (
                <p className="text-xs text-red-400">
                  {state.fieldErrors.end_minutes}
                </p>
              ) : null}
            </fieldset>
          </div>

          <p className="text-xs text-[#a7b0bc]">
            Times use your local 24-hour clock (00:00–24:00). Overlapping blocks
            are allowed.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="time-block-notes"
              className="block text-sm font-medium text-zinc-200"
            >
              Notes{" "}
              <span className="font-normal text-[#a7b0bc]">(optional)</span>
            </label>
            <textarea
              id="time-block-notes"
              name="notes"
              rows={3}
              maxLength={MAX_TIME_BLOCK_NOTES_LENGTH}
              defaultValue={block?.notes ?? ""}
              disabled={isPending}
              placeholder="Goals, checklist, or preparation notes…"
              aria-invalid={Boolean(state.fieldErrors?.notes)}
              aria-describedby={
                state.fieldErrors?.notes ? "time-block-notes-error" : undefined
              }
              className={`${INPUT_CLASS} resize-y`}
            />
            {state.fieldErrors?.notes ? (
              <p id="time-block-notes-error" className="text-xs text-red-400">
                {state.fieldErrors.notes}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-950 shadow-xs transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-65"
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
                "Create time block"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
