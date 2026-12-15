"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import {
  archiveHabitAction,
  checkInHabitAction,
  undoHabitCheckInAction,
} from "@/app/actions/habits";
import { HabitFormDialog } from "@/components/habits/habit-form-dialog";
import { HabitHeatmap } from "@/components/habits/habit-heatmap";
import {
  computeHabitAnalytics,
  type HabitAnalytics,
} from "@/lib/habits/analytics";
import {
  DEFAULT_HABIT_COLOR,
  formatWeekdays,
  FREQUENCY_LABELS,
  HABIT_FILTERS,
  type HabitDateContext,
  type HabitFilter,
  type HabitFrequency,
  type HabitRow,
  isHabitFrequency,
  isHabitScheduledForWeekday,
} from "@/lib/validations/habits";

type HabitsWorkspaceProps = {
  habits: HabitRow[];
  analyticsByHabit: Record<string, HabitAnalytics>;
  dateContext: HabitDateContext;
  loadError?: string;
};

type FeedbackState = {
  type: "success" | "error";
  message: string;
} | null;

type PendingAction = {
  habitId: string;
  kind: "checkin" | "undo" | "archive";
} | null;

const FILTER_LABELS: Record<HabitFilter, string> = {
  active: "All active",
  daily: "Daily",
  weekly: "Weekly",
  archived: "Archived",
};

const EMPTY_STATES: Record<
  HabitFilter,
  { title: string; description: string; showCreate: boolean }
> = {
  active: {
    title: "No active habits yet",
    description:
      "Create your first daily or weekly habit to start building steady routines.",
    showCreate: true,
  },
  daily: {
    title: "No daily habits",
    description: "Daily habits will appear here once you add one.",
    showCreate: true,
  },
  weekly: {
    title: "No weekly habits",
    description:
      "Weekly habits will appear here when you create a weekly target.",
    showCreate: true,
  },
  archived: {
    title: "No archived habits",
    description:
      "Habits you archive are kept here so you can restore them anytime.",
    showCreate: false,
  },
};

function matchesFilter(habit: HabitRow, filter: HabitFilter): boolean {
  const isArchived = habit.archived_at !== null;

  switch (filter) {
    case "active":
      return !isArchived;
    case "daily":
      return !isArchived && habit.frequency === "daily";
    case "weekly":
      return !isArchived && habit.frequency === "weekly";
    case "archived":
      return isArchived;
  }
}

function formatReadableDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function HabitsWorkspace({
  habits,
  analyticsByHabit,
  dateContext,
  loadError,
}: HabitsWorkspaceProps) {
  const [activeFilter, setActiveFilter] = useState<HabitFilter>("active");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitRow | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isPending, startTransition] = useTransition();

  const filterCounts = useMemo(() => {
    const counts: Record<HabitFilter, number> = {
      active: 0,
      daily: 0,
      weekly: 0,
      archived: 0,
    };

    for (const habit of habits) {
      if (habit.archived_at !== null) {
        counts.archived += 1;
      } else {
        counts.active += 1;
        if (habit.frequency === "daily") counts.daily += 1;
        if (habit.frequency === "weekly") counts.weekly += 1;
      }
    }

    return counts;
  }, [habits]);

  const visibleHabits = useMemo(
    () => habits.filter((habit) => matchesFilter(habit, activeFilter)),
    [habits, activeFilter]
  );

  const handleCloseForm = useCallback(() => {
    setIsCreateOpen(false);
    setEditingHabit(null);
  }, []);

  const handleFormSuccess = useCallback((message: string) => {
    setFeedback({ type: "success", message });
  }, []);

  const handleCheckIn = useCallback((habitId: string) => {
    setFeedback(null);
    setPendingAction({ habitId, kind: "checkin" });
    startTransition(async () => {
      const result = await checkInHabitAction({ habitId });
      setPendingAction(null);
      setFeedback({
        type: result.status === "success" ? "success" : "error",
        message:
          result.message ??
          (result.status === "success"
            ? "Check-in saved."
            : "Unable to save check-in."),
      });
    });
  }, []);

  const handleUndoCheckIn = useCallback((habitId: string) => {
    setFeedback(null);
    setPendingAction({ habitId, kind: "undo" });
    startTransition(async () => {
      const result = await undoHabitCheckInAction({ habitId });
      setPendingAction(null);
      setFeedback({
        type: result.status === "success" ? "success" : "error",
        message:
          result.message ??
          (result.status === "success"
            ? "Check-in undone."
            : "Unable to undo check-in."),
      });
    });
  }, []);

  const handleToggleArchive = useCallback(
    (habitId: string, shouldArchive: boolean) => {
      setFeedback(null);
      setPendingAction({ habitId, kind: "archive" });
      startTransition(async () => {
        const result = await archiveHabitAction({
          id: habitId,
          archived: shouldArchive,
        });
        setPendingAction(null);
        setFeedback({
          type: result.status === "success" ? "success" : "error",
          message:
            result.message ??
            (result.status === "success"
              ? shouldArchive
                ? "Habit archived."
                : "Habit restored."
              : "Unable to update habit."),
        });
      });
    },
    []
  );

  const emptyState = EMPTY_STATES[activeFilter];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Habits · {formatReadableDate(dateContext.todayIso)} (
            {dateContext.timezone})
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
            Your habits
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Check in on your daily and weekly routines.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setEditingHabit(null);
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
          New habit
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
        aria-label="Filter habits"
        className="flex flex-wrap items-center gap-2 border-b border-zinc-200/80 pb-4 dark:border-zinc-800/80"
      >
        {HABIT_FILTERS.map((filter) => {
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
                    : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {visibleHabits.length === 0 ? (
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
                d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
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
                setEditingHabit(null);
                setIsCreateOpen(true);
              }}
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Create habit
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleHabits.map((habit) => {
            const frequency: HabitFrequency = isHabitFrequency(habit.frequency)
              ? habit.frequency
              : "daily";
            const isArchived = habit.archived_at !== null;
            const isRowBusy =
              isPending && pendingAction?.habitId === habit.id;
            const isCheckingIn =
              isRowBusy && pendingAction?.kind === "checkin";
            const isUndoing = isRowBusy && pendingAction?.kind === "undo";
            const isArchiving = isRowBusy && pendingAction?.kind === "archive";

            const color = habit.color || DEFAULT_HABIT_COLOR;
            const weekdayText = formatWeekdays(habit.days_of_week);
            const analytics =
              analyticsByHabit[habit.id] ??
              computeHabitAnalytics(habit, [], dateContext);
            const { progress } = analytics;
            const isScheduledToday = isHabitScheduledForWeekday(
              habit.days_of_week,
              dateContext.todayWeekday
            );
            const canCheckIn =
              !isArchived && isScheduledToday && !progress.isCompleted;
            const canUndo = !isArchived && progress.todayCount > 0;

            return (
              <li
                key={habit.id}
                className={`rounded-2xl border bg-white p-4 shadow-2xs transition-colors dark:bg-zinc-900/70 ${
                  isArchived
                    ? "border-zinc-200/70 opacity-80 dark:border-zinc-800/70"
                    : progress.isCompleted
                      ? "border-emerald-200/90 dark:border-emerald-900/60"
                      : "border-zinc-200/90 hover:border-zinc-300 dark:border-zinc-800/90 dark:hover:border-zinc-700"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-zinc-950/5 dark:ring-white/10"
                      style={{ backgroundColor: color }}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold leading-snug text-zinc-950 dark:text-zinc-50 sm:text-[15px]">
                          {habit.name}
                        </p>

                        {!isArchived && progress.isCompleted ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <svg
                              viewBox="0 0 16 16"
                              fill="currentColor"
                              className="h-3 w-3"
                              aria-hidden="true"
                            >
                              <path
                                fillRule="evenodd"
                                d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z"
                                clipRule="evenodd"
                              />
                            </svg>
                            {frequency === "daily"
                              ? "Done today"
                              : "Weekly goal met"}
                          </span>
                        ) : !isArchived && !isScheduledToday ? (
                          <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                            Not scheduled today
                          </span>
                        ) : !isArchived && progress.todayCount > 0 ? (
                          <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300">
                            Checked in today ({progress.todayCount})
                          </span>
                        ) : null}

                        <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {FREQUENCY_LABELS[frequency]} · {habit.target_count}/
                          {frequency === "daily" ? "day" : "wk"}
                        </span>

                        {weekdayText ? (
                          <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                            {weekdayText}
                          </span>
                        ) : null}

                        {isArchived ? (
                          <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                            Archived
                          </span>
                        ) : null}
                      </div>

                      {habit.description ? (
                        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                          {habit.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {!isArchived ? (
                      <>
                        <button
                          type="button"
                          disabled={isRowBusy || !canCheckIn}
                          onClick={() => handleCheckIn(habit.id)}
                          aria-label={`Check in for ${habit.name}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                            progress.isCompleted
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-zinc-950 text-white shadow-2xs hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                          }`}
                        >
                          {isCheckingIn ? (
                            <>
                              <span
                                aria-hidden="true"
                                className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                              />
                              Saving…
                            </>
                          ) : progress.isCompleted ? (
                            "Completed"
                          ) : progress.current > 0 ? (
                            "Check in (+1)"
                          ) : (
                            "Check in"
                          )}
                        </button>

                        {canUndo ? (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => handleUndoCheckIn(habit.id)}
                            aria-label={`Undo today's check-in for ${habit.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                          >
                            {isUndoing ? (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                                />
                                Undoing…
                              </>
                            ) : (
                              "Undo"
                            )}
                          </button>
                        ) : null}
                      </>
                    ) : null}

                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => {
                        setFeedback(null);
                        setIsCreateOpen(false);
                        setEditingHabit(habit);
                      }}
                      className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => handleToggleArchive(habit.id, !isArchived)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                    >
                      {isArchiving ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                          />
                          {isArchived ? "Restoring…" : "Archiving…"}
                        </>
                      ) : isArchived ? (
                        "Restore"
                      ) : (
                        "Archive"
                      )}
                    </button>
                  </div>
                </div>

                {!isArchived ? (
                  <div className="mt-3 space-y-3 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70">
                    <div className="flex items-center gap-3">
                      <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                        {frequency === "daily" ? "Today" : "This week"}
                      </span>
                      <div
                        role="progressbar"
                        aria-label={`${habit.name} progress`}
                        aria-valuenow={progress.current}
                        aria-valuemin={0}
                        aria-valuemax={progress.target}
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${progress.percentage}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                      <span className="shrink-0 text-xs font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                        {progress.current} / {progress.target}
                      </span>
                    </div>

                    <div className="habit-analytics-panel">
                      <div className="habit-stats-grid">
                        <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50">
                          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Current streak
                          </p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
                            {analytics.currentStreak} {analytics.streakUnit}
                            {analytics.currentStreak === 1 ? "" : "s"}
                          </p>
                        </div>

                        <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50">
                          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Best streak
                          </p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
                            {analytics.bestStreak} {analytics.streakUnit}
                            {analytics.bestStreak === 1 ? "" : "s"}
                          </p>
                        </div>

                        <div
                          className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50"
                          title={`${analytics.completedUnits30d} / ${analytics.scheduledUnits30d} completed`}
                        >
                          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            30-day rate
                          </p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-100">
                            {analytics.completionRate30d}%
                          </p>
                        </div>
                      </div>

                      <HabitHeatmap
                        cells={analytics.heatmap30d}
                        color={color}
                        habitName={habit.name}
                      />
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {isCreateOpen || editingHabit ? (
        <HabitFormDialog
          key={editingHabit ? editingHabit.id : "create-habit"}
          habit={editingHabit}
          onClose={handleCloseForm}
          onSuccess={handleFormSuccess}
        />
      ) : null}
    </div>
  );
}
