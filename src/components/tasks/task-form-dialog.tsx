"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  createTaskAction,
  type TaskActionState,
  updateTaskAction,
} from "@/app/actions/tasks";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskRow,
} from "@/lib/validations/tasks";

const initialState: TaskActionState = {
  status: "idle",
};

type TaskFormDialogProps = {
  task: TaskRow | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

export function TaskFormDialog({
  task,
  onClose,
  onSuccess,
}: TaskFormDialogProps) {
  const isEditing = task !== null;
  const action = isEditing ? updateTaskAction : createTaskAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ?? (isEditing ? "Task updated." : "Task created.")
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
      aria-labelledby="task-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="task-dialog-title"
              className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              {isEditing ? "Edit task" : "Create task"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {isEditing
                ? "Update the details, status, priority, or due date."
                : "Capture a new task for your MyPilot workspace."}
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
          {isEditing ? <input type="hidden" name="id" value={task.id} /> : null}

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
              htmlFor="task-title"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Title <span className="text-red-500">*</span>
            </label>
            <input
              id="task-title"
              name="title"
              type="text"
              required
              autoFocus
              defaultValue={task?.title ?? ""}
              disabled={isPending}
              placeholder="e.g., Prepare weekly review"
              aria-invalid={Boolean(state.fieldErrors?.title)}
              aria-describedby={
                state.fieldErrors?.title ? "task-title-error" : undefined
              }
              className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
            />
            {state.fieldErrors?.title ? (
              <p
                id="task-title-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="task-notes"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Description{" "}
              <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <textarea
              id="task-notes"
              name="notes"
              rows={3}
              defaultValue={task?.notes ?? ""}
              disabled={isPending}
              placeholder="Add helpful context, links, or notes…"
              aria-invalid={Boolean(state.fieldErrors?.notes)}
              aria-describedby={
                state.fieldErrors?.notes ? "task-notes-error" : undefined
              }
              className="block w-full resize-y rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
            />
            {state.fieldErrors?.notes ? (
              <p
                id="task-notes-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {state.fieldErrors.notes}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="task-priority"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Priority
              </label>
              <select
                id="task-priority"
                name="priority"
                defaultValue={String(task?.priority ?? 3)}
                disabled={isPending}
                className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
              >
                {TASK_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.priority ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {state.fieldErrors.priority}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="task-due-date"
                className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
              >
                Due date{" "}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="task-due-date"
                name="due_date"
                type="date"
                defaultValue={task?.due_date ?? ""}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.due_date)}
                className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
              />
              {state.fieldErrors?.due_date ? (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {state.fieldErrors.due_date}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="task-status"
              className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              Status
            </label>
            <select
              id="task-status"
              name="status"
              defaultValue={task?.status ?? "todo"}
              disabled={isPending}
              className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
            >
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            {state.fieldErrors?.status ? (
              <p className="text-xs text-red-600 dark:text-red-400">
                {state.fieldErrors.status}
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
                "Create task"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
