"use client";

import Link from "next/link";
import {
  formatTimeBlockRange,
  type CalendarDayBucket,
  type CalendarTimeBlockInput,
} from "@/lib/calendar/schedule";
import {
  isTimeBlockCategory,
  TIME_BLOCK_CATEGORY_LABELS,
} from "@/lib/validations/calendar";
import { DEFAULT_HABIT_COLOR } from "@/lib/validations/habits";

const WEEKDAY_SHORT_LABELS: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

type CalendarWeekViewProps = {
  days: CalendarDayBucket[];
  selectedDateIso: string;
  onSelectDate: (dateIso: string) => void;
  onAddTimeBlock: (dateIso: string) => void;
  onEditTimeBlock: (block: CalendarTimeBlockInput) => void;
};

function formatShortMonthDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function CalendarWeekView({
  days,
  selectedDateIso,
  onSelectDate,
  onAddTimeBlock,
  onEditTimeBlock,
}: CalendarWeekViewProps) {
  return (
    <section
      aria-label="Week schedule"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
    >
      {days.map((day) => {
        const isSelected = day.dateIso === selectedDateIso;

        return (
          <article
            key={day.dateIso}
            className={`flex flex-col rounded-2xl border bg-[#14161b] shadow-xs transition-colors ${
              isSelected
                ? "border-zinc-300/60 ring-1 ring-zinc-300/30"
                : day.isToday
                  ? "border-sky-800/80"
                  : "border-[#2a2f38]"
            }`}
          >
            {/* Day header button */}
            <button
              type="button"
              onClick={() => onSelectDate(day.dateIso)}
              aria-pressed={isSelected}
              className="flex items-center justify-between gap-2 border-b border-[#2a2f38] px-3.5 py-3 text-left transition-colors hover:bg-[#1b1e24]/70"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                  {WEEKDAY_SHORT_LABELS[day.weekday]}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-50">
                  {formatShortMonthDay(day.dateIso)}
                </p>
              </div>
              {day.isToday ? (
                <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-950">
                  Today
                </span>
              ) : (
                <span className="text-[11px] font-medium tabular-nums text-[#a7b0bc]">
                  {day.counts.totalItems}
                </span>
              )}
            </button>

            <div className="flex flex-1 flex-col gap-3 p-3">
              {/* Timed schedule (ordered by start_minutes) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-amber-300/90">
                    Schedule ({day.timeBlocks.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDate(day.dateIso);
                      onAddTimeBlock(day.dateIso);
                    }}
                    aria-label={`Add time block on ${day.dateIso}`}
                    className="rounded-md border border-[#2a2f38] bg-[#1b1e24] px-1.5 py-0.5 text-[10px] font-medium text-[#a7b0bc] transition-colors hover:border-[#3d4554] hover:text-zinc-100"
                  >
                    + Add
                  </button>
                </div>

                {day.timeBlocks.length > 0 ? (
                  <ul className="space-y-1.5">
                    {day.timeBlocks.map((block) => {
                      const categoryLabel = isTimeBlockCategory(block.category)
                        ? TIME_BLOCK_CATEGORY_LABELS[block.category]
                        : block.category;

                      return (
                        <li key={block.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectDate(day.dateIso);
                              onEditTimeBlock(block);
                            }}
                            className="w-full rounded-lg border border-amber-900/60 bg-amber-950/35 px-2.5 py-2 text-left transition-colors hover:border-amber-700/70 hover:bg-amber-950/55"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[10px] font-semibold tabular-nums text-amber-300">
                                {formatTimeBlockRange(
                                  block.start_minutes,
                                  block.end_minutes
                                )}
                              </span>
                              <span className="rounded bg-[#14161b]/80 px-1.5 py-0.5 text-[9px] font-medium text-[#a7b0bc]">
                                {categoryLabel}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-xs font-medium text-zinc-100">
                              {block.title}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[11px] text-[#a7b0bc]/60">No blocks</p>
                )}
              </div>

              {/* Tasks */}
              {day.tasks.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                    Tasks
                  </p>
                  <ul className="space-y-1.5">
                    {day.tasks.map(({ task, isCompleted, isOverdue }) => (
                      <li key={task.id}>
                        <Link
                          href="/tasks"
                          className={`block rounded-lg border px-2.5 py-1.5 text-xs font-medium leading-snug transition-colors hover:border-[#3d4554] ${
                            isOverdue
                              ? "border-red-900/60 bg-red-950/40 text-red-200"
                              : isCompleted
                                ? "border-[#2a2f38] bg-[#1b1e24] text-[#a7b0bc] line-through"
                                : "border-sky-900/60 bg-sky-950/40 text-sky-100"
                          }`}
                        >
                          {task.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Learning deadlines */}
              {day.learningDeadlines.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                    Learning
                  </p>
                  <ul className="space-y-1.5">
                    {day.learningDeadlines.map(
                      ({ item, isCompleted, isOverdue }) => (
                        <li key={item.id}>
                          <Link
                            href={`/learning/${item.id}`}
                            className={`block rounded-lg border px-2.5 py-1.5 text-xs font-medium leading-snug transition-colors hover:border-[#3d4554] ${
                              isOverdue
                                ? "border-red-900/60 bg-red-950/40 text-red-200"
                                : isCompleted
                                  ? "border-[#2a2f38] bg-[#1b1e24] text-[#a7b0bc] line-through"
                                  : "border-violet-900/60 bg-violet-950/40 text-violet-100"
                            }`}
                          >
                            {item.title}
                          </Link>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              ) : null}

              {/* Habits */}
              {day.habits.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]">
                    Habits ({day.counts.completedHabits}/{day.habits.length})
                  </p>
                  <ul className="space-y-1.5">
                    {day.habits.map((entry) => {
                      const color = entry.habit.color || DEFAULT_HABIT_COLOR;
                      return (
                        <li key={entry.habit.id}>
                          <Link
                            href="/habits"
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#2a2f38] bg-[#1b1e24] px-2.5 py-1.5 text-xs transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: color }}
                              />
                              <span
                                className={`truncate font-medium ${
                                  entry.isCompleted
                                    ? "text-emerald-300"
                                    : "text-zinc-200"
                                }`}
                              >
                                {entry.habit.name}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 text-[10px] font-medium tabular-nums ${
                                entry.isCompleted
                                  ? "text-emerald-400"
                                  : "text-[#a7b0bc]"
                              }`}
                            >
                              {entry.isCompleted
                                ? "Done"
                                : entry.habit.frequency === "weekly"
                                  ? `${entry.weekCount}/${entry.targetCount}`
                                  : `${entry.loggedCount}/${entry.targetCount}`}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {day.counts.totalItems === 0 ? (
                <p className="py-6 text-center text-xs text-[#a7b0bc]/70">
                  No items
                </p>
              ) : null}
            </div>
          </article>
        );
      })}
    </section>
  );
}
