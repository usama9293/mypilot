"use client";

import { getOrderedWeekdays } from "@/lib/calendar/dates";
import {
  formatMinutesToClock,
  type CalendarDayBucket,
} from "@/lib/calendar/schedule";

const WEEKDAY_SHORT_LABELS: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

type CalendarMonthViewProps = {
  days: CalendarDayBucket[];
  weekStartsOn: number;
  selectedDateIso: string;
  onSelectDate: (dateIso: string, isCurrentMonth: boolean) => void;
};

type CellChip = {
  id: string;
  label: string;
  tone:
    | "block"
    | "task"
    | "task-done"
    | "overdue"
    | "learning"
    | "learning-done";
};

const CHIP_TONE_CLASSES: Record<CellChip["tone"], string> = {
  block: "border-amber-900/60 bg-amber-950/50 text-amber-200",
  task: "border-sky-900/60 bg-sky-950/50 text-sky-200",
  "task-done": "border-[#2a2f38] bg-[#1b1e24] text-[#a7b0bc] line-through",
  overdue: "border-red-900/60 bg-red-950/50 text-red-200",
  learning: "border-violet-900/60 bg-violet-950/50 text-violet-200",
  "learning-done": "border-[#2a2f38] bg-[#1b1e24] text-[#a7b0bc] line-through",
};

function buildCellChips(day: CalendarDayBucket): CellChip[] {
  const chips: CellChip[] = [];

  for (const block of day.timeBlocks) {
    chips.push({
      id: `block-${block.id}`,
      label: `${formatMinutesToClock(block.start_minutes)} ${block.title}`,
      tone: "block",
    });
  }

  for (const entry of day.tasks) {
    chips.push({
      id: `task-${entry.task.id}`,
      label: entry.task.title,
      tone: entry.isOverdue
        ? "overdue"
        : entry.isCompleted
          ? "task-done"
          : "task",
    });
  }

  for (const entry of day.learningDeadlines) {
    chips.push({
      id: `learning-${entry.item.id}`,
      label: entry.item.title,
      tone: entry.isOverdue
        ? "overdue"
        : entry.isCompleted
          ? "learning-done"
          : "learning",
    });
  }

  return chips;
}

export function CalendarMonthView({
  days,
  weekStartsOn,
  selectedDateIso,
  onSelectDate,
}: CalendarMonthViewProps) {
  const orderedWeekdays = getOrderedWeekdays(weekStartsOn);

  return (
    <section
      aria-label="Month calendar grid"
      className="overflow-hidden rounded-2xl border border-[#2a2f38] bg-[#14161b] shadow-xs"
    >
      {/* Weekday header row */}
      <div className="grid grid-cols-7 border-b border-[#2a2f38] bg-[#1b1e24]/60">
        {orderedWeekdays.map((weekday) => (
          <div
            key={weekday}
            className="px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[#a7b0bc]"
          >
            {WEEKDAY_SHORT_LABELS[weekday]}
          </div>
        ))}
      </div>

      {/* 7-column day cells */}
      <div className="grid grid-cols-7 divide-x divide-y divide-[#2a2f38]/80">
        {days.map((day) => {
          const isSelected = day.dateIso === selectedDateIso;
          const dayNumber = Number(day.dateIso.slice(8, 10));
          const chips = buildCellChips(day);
          const visibleChips = chips.slice(0, 2);
          const overflowCount = Math.max(0, chips.length - visibleChips.length);
          const hasHabits = day.counts.scheduledHabits > 0;
          const allHabitsDone =
            hasHabits &&
            day.counts.completedHabits === day.counts.scheduledHabits;

          return (
            <button
              key={day.dateIso}
              type="button"
              onClick={() => onSelectDate(day.dateIso, day.isCurrentMonth)}
              aria-pressed={isSelected}
              aria-label={`${day.dateIso}: ${day.counts.timeBlocks} time blocks, ${day.counts.tasks} tasks, ${day.counts.learningDeadlines} learning deadlines, ${day.counts.completedHabits} of ${day.counts.scheduledHabits} habits done`}
              className={`group flex min-h-[86px] flex-col justify-between p-1.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-300 sm:min-h-[112px] sm:p-2 ${
                isSelected
                  ? "bg-[#1b1e24] ring-1 ring-inset ring-zinc-300/60"
                  : "bg-[#14161b] hover:bg-[#1b1e24]/70"
              } ${day.isCurrentMonth ? "" : "opacity-45"}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                    day.isToday
                      ? "bg-zinc-100 text-zinc-950"
                      : isSelected
                        ? "bg-[#2a2f38] text-zinc-50"
                        : "text-zinc-200 group-hover:text-zinc-50"
                  }`}
                >
                  {dayNumber}
                </span>

                {/* Subtle habit indicator */}
                {hasHabits ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                      allHabitsDone
                        ? "bg-emerald-950/60 text-emerald-300"
                        : day.counts.completedHabits > 0
                          ? "bg-emerald-950/35 text-emerald-400/90"
                          : "bg-[#1b1e24] text-[#a7b0bc]"
                    }`}
                    title={`${day.counts.completedHabits} of ${day.counts.scheduledHabits} habits completed`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        allHabitsDone
                          ? "bg-emerald-400"
                          : day.counts.completedHabits > 0
                            ? "bg-emerald-400/70"
                            : "bg-[#a7b0bc]/60"
                      }`}
                    />
                    <span className="hidden sm:inline">
                      {day.counts.completedHabits}/{day.counts.scheduledHabits}
                    </span>
                  </span>
                ) : null}
              </div>

              {/* Event indicators: compact dots on very small screens, chips on sm+ */}
              <div className="mt-1.5 space-y-1">
                {chips.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1 sm:hidden">
                      {chips.slice(0, 4).map((chip) => (
                        <span
                          key={chip.id}
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            chip.tone === "block"
                              ? "bg-amber-400"
                              : chip.tone === "overdue"
                                ? "bg-red-400"
                                : chip.tone === "learning" ||
                                    chip.tone === "learning-done"
                                  ? "bg-violet-400"
                                  : "bg-sky-400"
                          }`}
                        />
                      ))}
                      {chips.length > 4 ? (
                        <span className="text-[9px] font-medium text-[#a7b0bc]">
                          +{chips.length - 4}
                        </span>
                      ) : null}
                    </div>

                    <div className="hidden space-y-1 sm:block">
                      {visibleChips.map((chip) => (
                        <div
                          key={chip.id}
                          className={`truncate rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-tight ${CHIP_TONE_CLASSES[chip.tone]}`}
                        >
                          {chip.label}
                        </div>
                      ))}
                      {overflowCount > 0 ? (
                        <p className="px-1 text-[10px] font-medium text-[#a7b0bc]">
                          +{overflowCount} more
                        </p>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
