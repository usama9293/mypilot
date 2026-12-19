import Link from "next/link";
import { DashboardSectionError } from "@/components/dashboard/dashboard-section-error";
import type { HabitsBriefingSection } from "@/lib/dashboard/briefing";
import {
  DEFAULT_HABIT_COLOR,
  FREQUENCY_LABELS,
  isHabitFrequency,
} from "@/lib/validations/habits";

type DashboardHabitsSectionProps = {
  habits: HabitsBriefingSection;
};

export function DashboardHabitsSection({
  habits,
}: DashboardHabitsSectionProps) {
  return (
    <section
      aria-labelledby="dashboard-habits-heading"
      className="flex flex-col rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xs"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2
            id="dashboard-habits-heading"
            className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
          >
            Habits
          </h2>
          {!habits.error ? (
            <p className="mt-0.5 text-xs text-[#a7b0bc]">
              {habits.scheduledCount === 0
                ? "No habits scheduled today"
                : `${habits.completedCount} of ${habits.scheduledCount} completed${
                    habits.completionPercentage !== null
                      ? ` (${habits.completionPercentage}%)`
                      : ""
                  }`}
            </p>
          ) : null}
        </div>
        <Link
          href="/habits"
          className="text-xs font-medium text-[#a7b0bc] transition-colors hover:text-zinc-100"
        >
          Open Habits &rarr;
        </Link>
      </div>

      <div className="mt-4 flex-1">
        {habits.error ? (
          <DashboardSectionError
            title="Unable to load habits"
            message={habits.error}
          />
        ) : habits.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2a2f38] bg-[#1b1e24]/60 px-4 py-8 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No habits scheduled today
            </p>
            <p className="mt-1 text-xs text-[#a7b0bc]">
              Create or schedule a habit in the Habits module to track daily
              consistency.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {habits.completionPercentage !== null ? (
              <div
                role="progressbar"
                aria-label="Today's habit completion"
                aria-valuemin={0}
                aria-valuemax={habits.scheduledCount}
                aria-valuenow={habits.completedCount}
                className="h-2 w-full overflow-hidden rounded-full bg-[#1b1e24]"
              >
                <div
                  className={`h-full rounded-full transition-all ${
                    habits.remainingCount === 0
                      ? "bg-emerald-500 dark:bg-emerald-400"
                      : "bg-zinc-900 dark:bg-zinc-100"
                  }`}
                  style={{ width: `${habits.completionPercentage}%` }}
                />
              </div>
            ) : null}

            <ul className="space-y-2">
              {habits.items.map(({ habit, progress }) => {
                const freqLabel = isHabitFrequency(habit.frequency)
                  ? FREQUENCY_LABELS[habit.frequency]
                  : "Daily";

                return (
                  <li
                    key={habit.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: habit.color || DEFAULT_HABIT_COLOR,
                        }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-50">
                          {habit.name}
                        </p>
                        <p className="text-xs text-[#a7b0bc]">
                          {freqLabel} · {progress.current} / {progress.target}
                        </p>
                      </div>
                    </div>

                    <span
                      className={
                        progress.isCompleted
                          ? "shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : "shrink-0 rounded-full border border-[#2a2f38] bg-[#14161b] px-2.5 py-0.5 text-[11px] font-medium text-[#a7b0bc]"
                      }
                    >
                      {progress.isCompleted ? "Done" : "Pending"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
