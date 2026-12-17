import Link from "next/link";
import type {
  FinanceBriefingSection,
  HabitsBriefingSection,
  LearningBriefingSection,
  TasksBriefingSection,
} from "@/lib/dashboard/briefing";

type DashboardStatCardsProps = {
  tasks: TasksBriefingSection;
  habits: HabitsBriefingSection;
  finance: FinanceBriefingSection;
  learning: LearningBriefingSection;
};

export function DashboardStatCards({
  tasks,
  habits,
  finance,
  learning,
}: DashboardStatCardsProps) {
  const tasksTotalAttention = tasks.overdueCount + tasks.dueTodayCount;

  const netColorClass =
    finance.primarySummary?.netDirection === "positive"
      ? "text-emerald-600 dark:text-emerald-400"
      : finance.primarySummary?.netDirection === "negative"
        ? "text-red-600 dark:text-red-400"
        : "text-zinc-950 dark:text-zinc-50";

  return (
    <section
      aria-label="Daily overview metrics"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <Link
        href="/tasks"
        className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Tasks due &amp; overdue
        </p>
        <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-950 dark:text-zinc-50">
          {tasks.error ? "—" : tasksTotalAttention}
        </p>
        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {tasks.error
            ? "Unavailable"
            : `${tasks.dueTodayCount} today · ${tasks.overdueCount} overdue`}
        </p>
      </Link>

      <Link
        href="/habits"
        className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Habits today
        </p>
        <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-950 dark:text-zinc-50">
          {habits.error
            ? "—"
            : `${habits.completedCount} / ${habits.scheduledCount}`}
        </p>
        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {habits.error
            ? "Unavailable"
            : habits.scheduledCount === 0
              ? "None scheduled today"
              : habits.remainingCount === 0
                ? "All completed"
                : `${habits.remainingCount} remaining`}
        </p>
      </Link>

      <Link
        href="/finance"
        className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Monthly net cash flow
        </p>
        <p
          className={`mt-2 truncate text-2xl font-semibold tabular-nums tracking-tight ${
            finance.error ? "text-zinc-950 dark:text-zinc-50" : netColorClass
          }`}
        >
          {finance.error
            ? "—"
            : finance.primarySummary
              ? finance.primarySummary.formattedNet
              : `${finance.defaultCurrency} 0`}
        </p>
        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {finance.error
            ? "Unavailable"
            : finance.currencies.length > 1
              ? `${finance.primarySummary?.currency ?? finance.defaultCurrency} (+${finance.currencies.length - 1} more)`
              : finance.primarySummary
                ? `${finance.primarySummary.transactionCount} transactions`
                : "No activity this month"}
        </p>
      </Link>

      <Link
        href="/learning"
        className="group rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Weekly study time
        </p>
        <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-950 dark:text-zinc-50">
          {learning.error ? "—" : learning.formattedWeeklyStudyTime}
        </p>
        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {learning.error
            ? "Unavailable"
            : `${learning.weeklySessionCount} ${
                learning.weeklySessionCount === 1 ? "session" : "sessions"
              } · ${learning.activeItemsCount} active`}
        </p>
      </Link>
    </section>
  );
}
