"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  createHabitAction,
  type HabitActionState,
  updateHabitAction,
} from "@/app/actions/habits";
import {
  DEFAULT_HABIT_COLOR,
  FREQUENCY_LABELS,
  HABIT_COLOR_OPTIONS,
  HABIT_FREQUENCIES,
  type HabitRow,
  WEEKDAY_OPTIONS,
} from "@/lib/validations/habits";

const initialState: HabitActionState = {
  status: "idle",
};

type HabitFormDialogProps = {
  habit: HabitRow | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

export function HabitFormDialog({
  habit,
  onClose,
  onSuccess,
}: HabitFormDialogProps) {
  const isEditing = habit !== null;
  const action = isEditing ? updateHabitAction : createHabitAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  const [selectedDays, setSelectedDays] = useState<number[]>(
    () => habit?.days_of_week ?? []
  );
  const [selectedColor, setSelectedColor] = useState<string>(
    () => habit?.color || DEFAULT_HABIT_COLOR
  );

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ?? (isEditing ? "Habit updated." : "Habit created.")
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

  function toggleDay(dayValue: number) {
    setSelectedDays((prev) =>
      prev.includes(dayValue)
        ? prev.filter((item) => item !== dayValue)
        : [...prev, dayValue]
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="habit-dialog-title"
              className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {isEditing ? "Edit habit" : "Create habit"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {isEditing
                ? "Update the schedule, target count, or appearance."
                : "Define a recurring habit to build consistency in MyPilot."}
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
          {isEditing ? <input type="hidden" name="id" value={habit.id} /> : null}
          <input type="hidden" name="color" value={selectedColor} />
          {selectedDays.map((day) => (
            <input
              key={day}
              type="hidden"
              name="days_of_week"
              value={String(day)}
            />
          ))}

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
              htmlFor="habit-name"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Name <span className="text-red-500">*</span>
            </label>
            <input
              id="habit-name"
              name="name"
              type="text"
              required
              autoFocus
              defaultValue={habit?.name ?? ""}
              disabled={isPending}
              placeholder="e.g., Morning walk"
              aria-invalid={Boolean(state.fieldErrors?.name)}
              aria-describedby={
                state.fieldErrors?.name ? "habit-name-error" : undefined
              }
              className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
            />
            {state.fieldErrors?.name ? (
              <p
                id="habit-name-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="habit-description"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Description{" "}
              <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <textarea
              id="habit-description"
              name="description"
              rows={2}
              defaultValue={habit?.description ?? ""}
              disabled={isPending}
              placeholder="Why this habit matters or how to complete it…"
              aria-invalid={Boolean(state.fieldErrors?.description)}
              aria-describedby={
                state.fieldErrors?.description
                  ? "habit-description-error"
                  : undefined
              }
              className="block w-full resize-y rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
            />
            {state.fieldErrors?.description ? (
              <p
                id="habit-description-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.description}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="habit-frequency"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Frequency
              </label>
              <select
                id="habit-frequency"
                name="frequency"
                defaultValue={habit?.frequency ?? "daily"}
                disabled={isPending}
                className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
              >
                {HABIT_FREQUENCIES.map((freq) => (
                  <option key={freq} value={freq}>
                    {FREQUENCY_LABELS[freq]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.frequency ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {state.fieldErrors.frequency}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="habit-target-count"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Target count
              </label>
              <input
                id="habit-target-count"
                name="target_count"
                type="number"
                min={1}
                max={100}
                required
                defaultValue={habit?.target_count ?? 1}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.target_count)}
                className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
              />
              {state.fieldErrors?.target_count ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {state.fieldErrors.target_count}
                </p>
              ) : null}
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Weekdays{" "}
              <span className="font-normal text-zinc-400">(optional)</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_OPTIONS.map((day) => {
                const isSelected = selectedDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    disabled={isPending}
                    aria-pressed={isSelected}
                    aria-label={day.label}
                    onClick={() => toggleDay(day.value)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                      isSelected
                        ? "border-zinc-950 bg-zinc-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600"
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Leave unselected to apply across all days.
            </p>
            {state.fieldErrors?.days_of_week ? (
              <p className="text-xs text-red-600 dark:text-red-400">
                {state.fieldErrors.days_of_week}
              </p>
            ) : null}
          </fieldset>

          <fieldset className="space-y-2" data-selected-color={selectedColor}>
            <legend className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Color{" "}
              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                (
                {HABIT_COLOR_OPTIONS.find(
                  (option) =>
                    option.value.toLowerCase() === selectedColor.toLowerCase()
                )?.label ?? "Custom"}
                )
              </span>
            </legend>
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              {HABIT_COLOR_OPTIONS.map((option) => {
                const isSelected =
                  selectedColor.toLowerCase() === option.value.toLowerCase();
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={isPending}
                    aria-label={`Select ${option.label} color`}
                    aria-pressed={isSelected}
                    onClick={(event) => {
                      event.preventDefault();
                      setSelectedColor(option.value);
                    }}
                    className={`relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 transition-all hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-zinc-100 ${
                      isSelected
                        ? "scale-105 border-white ring-2 ring-zinc-950 ring-offset-2 ring-offset-white dark:border-zinc-900 dark:ring-zinc-100 dark:ring-offset-zinc-900"
                        : "border-black/10 dark:border-white/15"
                    }`}
                    style={{ backgroundColor: option.value }}
                    title={option.label}
                  >
                    {isSelected ? (
                      <svg
                        viewBox="0 0 16 16"
                        fill="currentColor"
                        className="h-3.5 w-3.5 text-white"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z"
                          clipRule="evenodd"
                        />
                      </svg>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {state.fieldErrors?.color ? (
              <p className="text-xs text-red-600 dark:text-red-400">
                {state.fieldErrors.color}
              </p>
            ) : null}
          </fieldset>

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
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-65 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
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
                "Create habit"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
