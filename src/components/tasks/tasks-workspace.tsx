"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import {
  deleteTaskAction,
  updateTaskStatusAction,
} from "@/app/actions/tasks";
import { DeleteTaskDialog } from "@/components/tasks/delete-task-dialog";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import {
  isTaskPriority,
  isTaskStatus,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_FILTERS,
  TASK_STATUSES,
  type TaskFilter,
  type TaskPriority,
  type TaskRow,
  type TaskStatus,
} from "@/lib/validations/tasks";

type TasksWorkspaceProps = {
  tasks: TaskRow[];
  todayIso: string;
  loadError?: string;
};

type FeedbackState = {
  type: "success" | "error";
  message: string;
} | null;

const FILTER_LABELS: Record<TaskFilter, string> = {
  all: "All",
  today: "Today",
  upcoming: "Upcoming",
  overdue: "Overdue",
  completed: "Completed",
};

const EMPTY_STATES: Record<
  TaskFilter,
  { title: string; description: string; showCreate: boolean }
> = {
  all: {
    title: "No tasks yet",
    description:
      "Create your first task to start organizing your priorities in MyPilot.",
    showCreate: true,
  },
  today: {
    title: "Nothing due today",
    description:
      "Tasks with today's due date will appear here. Add one or check Upcoming.",
    showCreate: true,
  },
  upcoming: {
    title: "No upcoming tasks",
    description:
      "Tasks scheduled for future dates will show up here so you can plan ahead.",
    showCreate: true,
  },
  overdue: {
    title: "No overdue tasks",
    description: "You're all caught up — nothing has slipped past its due date.",
    showCreate: false,
  },
  completed: {
    title: "No completed tasks yet",
    description: "Tasks you mark as done will be collected here.",
    showCreate: false,
  },
};

function matchesFilter(
  task: TaskRow,
  filter: TaskFilter,
  todayIso: string
): boolean {
  const isActive = task.status !== "done" && task.status !== "archived";

  switch (filter) {
    case "all":
      return true;
    case "today":
      return isActive && task.due_date === todayIso;
    case "upcoming":
      return isActive && task.due_date !== null && task.due_date > todayIso;
    case "overdue":
      return isActive && task.due_date !== null && task.due_date < todayIso;
    case "completed":
      return task.status === "done";
  }
}

function formatDueDate(dueDate: string, todayIso: string): string {
  if (dueDate === todayIso) {
    return "Today";
  }

  const [year, month, day] = dueDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const [todayYear] = todayIso.split("-").map(Number);

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(year !== todayYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(date);
}

function getPriorityBadgeClasses(priority: TaskPriority): string {
  switch (priority) {
    case 1:
      return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300";
    case 2:
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300";
    case 3:
      return "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
    case 4:
      return "border-zinc-200/80 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";
  }
}

export function TasksWorkspace({
  tasks,
  todayIso,
  loadError,
}: TasksWorkspaceProps) {
  const [activeFilter, setActiveFilter] = useState<TaskFilter>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskRow | null>(null);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isPending, startTransition] = useTransition();

  const filterCounts = useMemo(() => {
    const counts: Record<TaskFilter, number> = {
      all: tasks.length,
      today: 0,
      upcoming: 0,
      overdue: 0,
      completed: 0,
    };

    for (const task of tasks) {
      if (matchesFilter(task, "today", todayIso)) counts.today += 1;
      if (matchesFilter(task, "upcoming", todayIso)) counts.upcoming += 1;
      if (matchesFilter(task, "overdue", todayIso)) counts.overdue += 1;
      if (matchesFilter(task, "completed", todayIso)) counts.completed += 1;
    }

    return counts;
  }, [tasks, todayIso]);

  const visibleTasks = useMemo(
    () => tasks.filter((task) => matchesFilter(task, activeFilter, todayIso)),
    [tasks, activeFilter, todayIso]
  );

  const handleCloseForm = useCallback(() => {
    setIsCreateOpen(false);
    setEditingTask(null);
  }, []);

  const handleFormSuccess = useCallback((message: string) => {
    setFeedback({ type: "success", message });
  }, []);

  const handleStatusChange = useCallback(
    (taskId: string, nextStatus: TaskStatus) => {
      setFeedback(null);
      setPendingTaskId(taskId);
      startTransition(async () => {
        const result = await updateTaskStatusAction({
          id: taskId,
          status: nextStatus,
        });
        setPendingTaskId(null);
        setFeedback({
          type: result.status === "success" ? "success" : "error",
          message:
            result.message ??
            (result.status === "success"
              ? "Task updated."
              : "Unable to update task."),
        });
      });
    },
    []
  );

  const handleConfirmDelete = useCallback(() => {
    if (!deletingTask) return;

    const taskId = deletingTask.id;
    setFeedback(null);
    setPendingTaskId(taskId);
    startTransition(async () => {
      const result = await deleteTaskAction({ id: taskId });
      setPendingTaskId(null);
      if (result.status === "success") {
        setDeletingTask(null);
      }
      setFeedback({
        type: result.status === "success" ? "success" : "error",
        message:
          result.message ??
          (result.status === "success"
            ? "Task deleted."
            : "Unable to delete task."),
      });
    });
  }, [deletingTask]);

  const emptyState = EMPTY_STATES[activeFilter];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Tasks
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
            Your tasks
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Plan, prioritize, and track what matters next.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setEditingTask(null);
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus:ring-zinc-100/20 sm:self-auto"
        >
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
          </svg>
          New task
        </button>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/90 px-5 py-3.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          {loadError}
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-red-200 bg-red-50/90 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="rounded-lg px-2 py-0.5 text-xs font-medium opacity-75 transition-opacity hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Filter tasks"
        className="flex flex-wrap items-center gap-2 border-b border-zinc-200/80 pb-4 dark:border-zinc-800/80"
      >
        {TASK_FILTERS.map((filter) => {
          const isSelected = activeFilter === filter;
          const count = filterCounts[filter];

          return (
            <button
              key={filter}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveFilter(filter)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                isSelected
                  ? "bg-zinc-950 text-white shadow-2xs dark:bg-zinc-100 dark:text-zinc-950"
                  : "border border-zinc-200/80 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
              }`}
            >
              <span>{FILTER_LABELS[filter]}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                  isSelected
                    ? "bg-white/20 text-white dark:bg-zinc-950/15 dark:text-zinc-950"
                    : filter === "overdue" && count > 0
                      ? "bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300"
                      : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {visibleTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300/90 bg-white/70 px-6 py-14 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              />
            </svg>
          </div>
          <h2 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-100">
            {emptyState.title}
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
            {emptyState.description}
          </p>
          {emptyState.showCreate ? (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setEditingTask(null);
                setIsCreateOpen(true);
              }}
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Create task
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleTasks.map((task) => {
            const status: TaskStatus = isTaskStatus(task.status)
              ? task.status
              : "todo";
            const priority: TaskPriority = isTaskPriority(task.priority)
              ? task.priority
              : 3;
            const isDone = status === "done";
            const isArchived = status === "archived";
            const isRowBusy = isPending && pendingTaskId === task.id;
            const isOverdue =
              !isDone &&
              !isArchived &&
              task.due_date !== null &&
              task.due_date < todayIso;
            const isDueToday =
              !isDone && !isArchived && task.due_date === todayIso;

            return (
              <li
                key={task.id}
                className={`rounded-2xl border bg-white p-4 shadow-2xs transition-colors dark:bg-zinc-900/70 sm:p-5 ${
                  isDone || isArchived
                    ? "border-zinc-200/70 opacity-80 dark:border-zinc-800/70"
                    : "border-zinc-200/90 hover:border-zinc-300 dark:border-zinc-800/90 dark:hover:border-zinc-700"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() =>
                        handleStatusChange(task.id, isDone ? "todo" : "done")
                      }
                      aria-label={
                        isDone
                          ? `Mark "${task.title}" as todo`
                          : `Mark "${task.title}" as completed`
                      }
                      aria-pressed={isDone}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-900/20 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-zinc-100/20 ${
                        isDone
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-zinc-300 bg-white hover:border-zinc-500 dark:border-zinc-600 dark:bg-zinc-950 dark:hover:border-zinc-400"
                      }`}
                    >
                      {isRowBusy ? (
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                        />
                      ) : isDone ? (
                        <svg
                          viewBox="0 0 16 16"
                          fill="currentColor"
                          className="h-3.5 w-3.5"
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

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium leading-snug sm:text-[15px] ${
                          isDone
                            ? "text-zinc-500 line-through dark:text-zinc-400"
                            : "text-zinc-950 dark:text-zinc-50"
                        }`}
                      >
                        {task.title}
                      </p>

                      {task.notes ? (
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                          {task.notes}
                        </p>
                      ) : null}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-medium ${getPriorityBadgeClasses(
                            priority
                          )}`}
                        >
                          {PRIORITY_LABELS[priority]}
                        </span>

                        {task.due_date ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium ${
                              isOverdue
                                ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                                : isDueToday
                                  ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                                  : "border-zinc-200/80 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                            }`}
                          >
                            {isOverdue ? "Overdue · " : ""}
                            {formatDueDate(task.due_date, todayIso)}
                          </span>
                        ) : null}

                        {isArchived ? (
                          <span className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                            Archived
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <label className="sr-only" htmlFor={`status-${task.id}`}>
                      Status for {task.title}
                    </label>
                    <select
                      id={`status-${task.id}`}
                      value={status}
                      disabled={isRowBusy}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (isTaskStatus(value)) {
                          handleStatusChange(task.id, value);
                        }
                      }}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 focus:border-zinc-900 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:focus:border-zinc-300"
                    >
                      {TASK_STATUSES.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>
                          {STATUS_LABELS[statusOption]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => {
                        setFeedback(null);
                        setIsCreateOpen(false);
                        setEditingTask(task);
                      }}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => {
                        setFeedback(null);
                        setDeletingTask(task);
                      }}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {isCreateOpen || editingTask ? (
        <TaskFormDialog
          key={editingTask ? editingTask.id : "create-task"}
          task={editingTask}
          onClose={handleCloseForm}
          onSuccess={handleFormSuccess}
        />
      ) : null}

      {deletingTask ? (
        <DeleteTaskDialog
          task={deletingTask}
          isDeleting={isPending && pendingTaskId === deletingTask.id}
          onCancel={() => setDeletingTask(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </div>
  );
}
