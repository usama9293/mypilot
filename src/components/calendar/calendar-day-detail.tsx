"use client";

import Link from "next/link";
import { formatDayLabel } from "@/lib/calendar/dates";
import {
  formatTimeBlockRange,
  type CalendarDayBucket,
  type CalendarTimeBlockInput,
} from "@/lib/calendar/schedule";
import {
  isTimeBlockCategory,
  TIME_BLOCK_CATEGORY_LABELS,
} from "@/lib/validations/calendar";
import {
  DEFAULT_HABIT_COLOR,
  FREQUENCY_LABELS,
  isHabitFrequency,
} from "@/lib/validations/habits";
import {
  isLearningItemType,
  LEARNING_STATUS_LABELS,
  LEARNING_TYPE_LABELS,
  isLearningStatus,
} from "@/lib/validations/learning";
import {
  isTaskPriority,
  PRIORITY_LABELS,
  STATUS_LABELS,
  isTaskStatus,
} from "@/lib/validations/tasks";

type CalendarDayDetailProps = {
  day: CalendarDayBucket | null;
  isBusy?: boolean;
  onAddTimeBlock: (dateIso: string) => void;
  onEditTimeBlock: (block: CalendarTimeBlockInput) => void;
  onDeleteTimeBlock: (block: CalendarTimeBlockInput) => void;
};

export function CalendarDayDetail({
  day,
  isBusy = false,
  onAddTimeBlock,
  onEditTimeBlock,
  onDeleteTimeBlock,
}: CalendarDayDetailProps) {
  if (!day) {
    return (
      <aside className="rounded-2xl border border-[#2a2f38] bg-[#14161b] p-5 shadow-xs">
        <p className="text-sm text-[#a7b0bc]">
          Select a date on the calendar to inspect its schedule.
        </p>
      </aside>
    );
  }

  const hasAnyItems = day.counts.totalItems > 0;

  return (
    <aside
      aria-label={`Schedule for ${day.dateIso}`}
      className="flex flex-col gap-5 rounded-2xl border border-[#2a2f38] bg-[#14161b] p-5 shadow-xs"
    >
      <div className="border-b border-[#2a2f38] pb-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#a7b0bc]">
                Selected Day
              </p>
              {day.isToday ? (
                <span className="inline-flex items-center rounded-full border border-sky-900/60 bg-sky-950/50 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  Today
                </span>
              ) : null}
            </div>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-zinc-50">
              {formatDayLabel(day.dateIso)}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onAddTimeBlock(day.dateIso)}
            disabled={isBusy}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#2a2f38] bg-[#1b1e24] px-2.5 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:border-[#3d4554] hover:bg-[#21252d] disabled:opacity-50"
          >
            + Time block
          </button>
        </div>

        <p className="mt-1.5 text-xs text-[#a7b0bc]">
          {day.counts.timeBlocks}{" "}
          {day.counts.timeBlocks === 1 ? "block" : "blocks"} ·{" "}
          {day.counts.tasks} {day.counts.tasks === 1 ? "task" : "tasks"} ·{" "}
          {day.counts.learningDeadlines}{" "}
          {day.counts.learningDeadlines === 1 ? "deadline" : "deadlines"} ·{" "}
          {day.counts.completedHabits}/{day.counts.scheduledHabits} habits
        </p>
      </div>

      {!hasAnyItems ? (
        <div className="rounded-xl border border-dashed border-[#2a2f38] bg-[#1b1e24]/50 px-4 py-8 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nothing scheduled for this day
          </p>
          <p className="mt-1 text-xs text-[#a7b0bc]">
            Add a time block or schedule tasks, habits, and learning target
            dates.
          </p>
          <button
            type="button"
            onClick={() => onAddTimeBlock(day.dateIso)}
            disabled={isBusy}
            className="mt-4 inline-flex items-center justify-center rounded-xl bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-50"
          >
            Add time block
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Planned Time Blocks */}
          <section aria-label="Time blocks">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-amber-400"
                />
                Time Blocks ({day.timeBlocks.length})
              </h3>
            </div>

            {day.timeBlocks.length === 0 ? (
              <p className="text-xs text-[#a7b0bc]/80">
                No time blocks planned.
              </p>
            ) : (
              <ul className="space-y-2">
                {day.timeBlocks.map((block) => {
                  const categoryLabel = isTimeBlockCategory(block.category)
                    ? TIME_BLOCK_CATEGORY_LABELS[block.category]
                    : block.category;

                  return (
                    <li
                      key={block.id}
                      className="rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3.5 py-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold tabular-nums text-amber-300">
                              {formatTimeBlockRange(
                                block.start_minutes,
                                block.end_minutes
                              )}
                            </span>
                            <span className="rounded-full border border-[#2a2f38] bg-[#14161b] px-2 py-0.5 text-[10px] font-medium text-[#a7b0bc]">
                              {categoryLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium leading-snug text-zinc-100">
                            {block.title}
                          </p>
                          {block.notes ? (
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#a7b0bc]">
                              {block.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTimeBlock(block)}
                            disabled={isBusy}
                            aria-label={`Edit time block ${block.title}`}
                            className="rounded-lg border border-[#2a2f38] bg-[#14161b] px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d] disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTimeBlock(block)}
                            disabled={isBusy}
                            aria-label={`Delete time block ${block.title}`}
                            className="rounded-lg border border-[#2a2f38] bg-[#14161b] px-2 py-1 text-[11px] font-medium text-red-400 transition-colors hover:border-red-900/60 hover:bg-red-950/40 disabled:opacity-50"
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
          </section>
          {/* Tasks */}
          <section aria-label="Tasks due">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-sky-400"
                />
                Tasks ({day.tasks.length})
              </h3>
              <Link
                href="/tasks"
                className="text-xs font-medium text-[#a7b0bc] transition-colors hover:text-zinc-100"
              >
                Open Tasks →
              </Link>
            </div>

            {day.tasks.length === 0 ? (
              <p className="text-xs text-[#a7b0bc]/80">No tasks due.</p>
            ) : (
              <ul className="space-y-2">
                {day.tasks.map(({ task, isCompleted, isOverdue }) => {
                  const priorityLabel = isTaskPriority(task.priority)
                    ? PRIORITY_LABELS[task.priority]
                    : "Medium";
                  const statusLabel = isTaskStatus(task.status)
                    ? STATUS_LABELS[task.status]
                    : task.status;

                  return (
                    <li key={task.id}>
                      <Link
                        href="/tasks"
                        className="block rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3.5 py-2.5 transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-sm font-medium leading-snug ${
                              isCompleted
                                ? "text-[#a7b0bc] line-through"
                                : "text-zinc-100"
                            }`}
                          >
                            {task.title}
                          </span>
                          {isOverdue ? (
                            <span className="shrink-0 rounded-full border border-red-900/60 bg-red-950/50 px-2 py-0.5 text-[10px] font-medium text-red-300">
                              Overdue
                            </span>
                          ) : isCompleted ? (
                            <span className="shrink-0 rounded-full border border-emerald-900/60 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                              Done
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11px] text-[#a7b0bc]">
                          {priorityLabel} priority · {statusLabel}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Learning deadlines */}
          <section aria-label="Learning deadlines">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-violet-400"
                />
                Learning ({day.learningDeadlines.length})
              </h3>
              <Link
                href="/learning"
                className="text-xs font-medium text-[#a7b0bc] transition-colors hover:text-zinc-100"
              >
                Open Learning →
              </Link>
            </div>

            {day.learningDeadlines.length === 0 ? (
              <p className="text-xs text-[#a7b0bc]/80">
                No learning target dates.
              </p>
            ) : (
              <ul className="space-y-2">
                {day.learningDeadlines.map(
                  ({ item, isCompleted, isOverdue }) => {
                    const typeLabel = isLearningItemType(item.item_type)
                      ? LEARNING_TYPE_LABELS[item.item_type]
                      : "Other";
                    const statusLabel = isLearningStatus(item.status)
                      ? LEARNING_STATUS_LABELS[item.status]
                      : item.status;

                    return (
                      <li key={item.id}>
                        <Link
                          href={`/learning/${item.id}`}
                          className="block rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3.5 py-2.5 transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`text-sm font-medium leading-snug ${
                                isCompleted
                                  ? "text-[#a7b0bc] line-through"
                                  : "text-zinc-100"
                              }`}
                            >
                              {item.title}
                            </span>
                            {isOverdue ? (
                              <span className="shrink-0 rounded-full border border-red-900/60 bg-red-950/50 px-2 py-0.5 text-[10px] font-medium text-red-300">
                                Past target
                              </span>
                            ) : isCompleted ? (
                              <span className="shrink-0 rounded-full border border-emerald-900/60 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                                Completed
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-[11px] text-[#a7b0bc]">
                            {typeLabel} · {statusLabel}
                            {item.total_units !== null
                              ? ` · ${item.completed_units}/${item.total_units} ${item.unit_label}`
                              : ""}
                          </p>
                        </Link>
                      </li>
                    );
                  }
                )}
              </ul>
            )}
          </section>

          {/* Habits */}
          <section aria-label="Scheduled habits">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-emerald-400"
                />
                Habits ({day.counts.completedHabits}/{day.habits.length})
              </h3>
              <Link
                href="/habits"
                className="text-xs font-medium text-[#a7b0bc] transition-colors hover:text-zinc-100"
              >
                Open Habits →
              </Link>
            </div>

            {day.habits.length === 0 ? (
              <p className="text-xs text-[#a7b0bc]/80">
                No habits scheduled for this weekday.
              </p>
            ) : (
              <ul className="space-y-2">
                {day.habits.map((entry) => {
                  const color = entry.habit.color || DEFAULT_HABIT_COLOR;
                  const freqLabel = isHabitFrequency(entry.habit.frequency)
                    ? FREQUENCY_LABELS[entry.habit.frequency]
                    : entry.habit.frequency;
                  const progressText =
                    entry.habit.frequency === "weekly"
                      ? `${entry.weekCount}/${entry.targetCount} this week`
                      : `${entry.loggedCount}/${entry.targetCount} today`;

                  return (
                    <li key={entry.habit.id}>
                      <Link
                        href="/habits"
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3.5 py-2.5 transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-100">
                              {entry.habit.name}
                            </p>
                            <p className="text-[11px] text-[#a7b0bc]">
                              {freqLabel} · {progressText}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                            entry.isCompleted
                              ? "border-emerald-900/60 bg-emerald-950/50 text-emerald-300"
                              : entry.isCheckedInOnDay
                                ? "border-sky-900/60 bg-sky-950/50 text-sky-300"
                                : "border-[#2a2f38] bg-[#14161b] text-[#a7b0bc]"
                          }`}
                        >
                          {entry.isCompleted
                            ? "Done"
                            : entry.isCheckedInOnDay
                              ? "In progress"
                              : "Scheduled"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </aside>
  );
}
