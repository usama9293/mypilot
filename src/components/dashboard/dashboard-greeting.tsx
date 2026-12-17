import type {
  DailyGreeting,
  DashboardDateContext,
} from "@/lib/dashboard/date-context";

type DashboardGreetingProps = {
  greeting: DailyGreeting;
  dateContext: Pick<
    DashboardDateContext,
    "todayIso" | "formattedTodayLabel" | "timezone"
  >;
  subtitle?: string;
};

export function DashboardGreeting({
  greeting,
  dateContext,
  subtitle = "Here is your daily briefing across tasks, habits, finance, and learning.",
}: DashboardGreetingProps) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Daily Briefing
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
          {greeting.fullGreeting}
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          {subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
        <time
          dateTime={dateContext.todayIso}
          className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          {dateContext.formattedTodayLabel}
        </time>
        <span className="inline-flex items-center rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {dateContext.timezone}
        </span>
      </div>
    </header>
  );
}
