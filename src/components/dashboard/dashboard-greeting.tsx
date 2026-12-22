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
    <header className="flex flex-col gap-4 border-b border-[#2a2f38] pb-6 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#a7b0bc]">
          Daily Briefing
        </p>
        <h1 className="mt-1 text-[32px] leading-[1.18] font-semibold tracking-[-0.025em] text-zinc-50">
          {greeting.fullGreeting}
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px] leading-[1.45] text-[#a7b0bc]">
          {subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end md:gap-1.5">
        <time
          dateTime={dateContext.todayIso}
          className="text-sm font-medium text-zinc-100"
        >
          {dateContext.formattedTodayLabel}
        </time>
        <span className="inline-flex items-center rounded-full border border-[#2a2f38] bg-[#14161b] px-2.5 py-0.5 text-xs text-[#a7b0bc]">
          {dateContext.timezone}
        </span>
      </div>
    </header>
  );
}
