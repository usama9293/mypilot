import type { HeatmapDayCell } from "@/lib/habits/analytics";

type HabitHeatmapProps = {
  cells: HeatmapDayCell[];
  color?: string;
  habitName: string;
};

const LEVEL_CLASSES: Record<1 | 2 | 3 | 4, string> = {
  1: "habit-cell-l1",
  2: "habit-cell-l2",
  3: "habit-cell-l3",
  4: "habit-cell-l4",
};

export function HabitHeatmap({ cells, habitName }: HabitHeatmapProps) {
  const startLabel = cells[0]?.label ?? "";

  return (
    <div className="shrink-0 space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
        <span>Last 30 days</span>
        <div className="flex items-center gap-1" aria-hidden="true">
          <span>Less</span>
          <span className="habit-heatmap-cell habit-cell-empty" />
          {([1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={`habit-heatmap-cell ${LEVEL_CLASSES[lvl]}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      <div
        role="img"
        aria-label={`30-day progress heatmap for ${habitName}`}
        className="habit-heatmap-grid"
      >
        {cells.map((cell) => {
          const isUnscheduledEmpty = !cell.scheduled && cell.level === 0;
          const activeLevel = cell.level === 0 ? null : cell.level;
          const stateClass =
            activeLevel !== null
              ? LEVEL_CLASSES[activeLevel]
              : isUnscheduledEmpty
                ? "habit-cell-unscheduled"
                : cell.isBeforeCreation
                  ? "habit-cell-before"
                  : "habit-cell-empty";

          return (
            <div
              key={cell.date}
              title={cell.tooltip}
              aria-label={cell.tooltip}
              className={`habit-heatmap-cell ${stateClass}${
                cell.isToday ? " habit-cell-today" : ""
              }`}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
        <span>{startLabel}</span>
        <span>Today</span>
      </div>
    </div>
  );
}
