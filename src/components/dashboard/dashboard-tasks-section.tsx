import Link from "next/link";
import { DashboardSectionError } from "@/components/dashboard/dashboard-section-error";
import type { TasksBriefingSection } from "@/lib/dashboard/briefing";
import {
  isTaskPriority,
  PRIORITY_LABELS,
  type TaskPriority,
} from "@/lib/validations/tasks";

type DashboardTasksSectionProps = {
  tasks: TasksBriefingSection;
};

const PRIORITY_BADGE_CLASSES: Record<TaskPriority, string> = {
  1: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300",
  2: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300",
  3: "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  4: "border-zinc-200 bg-white text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400",
};

export function DashboardTasksSection({ tasks }: DashboardTasksSectionProps) {
  const overdueTasks = tasks.focusTasks.filter((task) => task.isOverdue);
  const dueTodayTasks = tasks.focusTasks.filter((task) => task.isDueToday);

  return (
    <section
      aria-labelledby="dashboard-tasks-heading"
      className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2
            id="dashboard-tasks-heading"
            className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
          >
            Tasks
          </h2>
          {!tasks.error ? (
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {tasks.overdueCount} overdue · {tasks.dueTodayCount} due today ·{" "}
              {tasks.completedTodayCount} completed today
            </p>
          ) : null}
        </div>
        <Link
          href="/tasks"
          className="text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          View all &rarr;
        </Link>
      </div>

      <div className="mt-4 flex-1">
        {tasks.error ? (
          <DashboardSectionError
            title="Unable to load tasks"
            message={tasks.error}
          />
        ) : tasks.focusTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 px-4 py-8 text-center dark:border-zinc-800 dark:bg-zinc-950/40">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              All clear for today
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {tasks.completedTodayCount > 0
                ? `You completed ${tasks.completedTodayCount} ${
                    tasks.completedTodayCount === 1 ? "task" : "tasks"
                  } today.`
                : "No overdue tasks or tasks due today."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {overdueTasks.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-red-600 dark:text-red-400">
                  Overdue
                </p>
                <ul className="space-y-2">
                  {overdueTasks.map((task) => {
                    const priority: TaskPriority = isTaskPriority(task.priority)
                      ? task.priority
                      : 3;
                    return (
                      <li key={task.id}>
                        <Link
                          href="/tasks"
                          className="flex items-center justify-between gap-3 rounded-xl border border-red-200/70 bg-red-50/40 px-3.5 py-2.5 transition-colors hover:border-red-300 dark:border-red-900/40 dark:bg-red-950/20 dark:hover:border-red-800/60"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-50">
                              {task.title}
                            </p>
                            {task.due_date ? (
                              <p className="mt-0.5 text-xs text-red-600 dark:text-red-400">
                                Due {task.due_date}
                              </p>
                            ) : null}
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_BADGE_CLASSES[priority]}`}
                          >
                            {PRIORITY_LABELS[priority]}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {dueTodayTasks.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Due today
                </p>
                <ul className="space-y-2">
                  {dueTodayTasks.map((task) => {
                    const priority: TaskPriority = isTaskPriority(task.priority)
                      ? task.priority
                      : 3;
                    return (
                      <li key={task.id}>
                        <Link
                          href="/tasks"
                          className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-3.5 py-2.5 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:border-zinc-700"
                        >
                          <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-50">
                            {task.title}
                          </p>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_BADGE_CLASSES[priority]}`}
                          >
                            {PRIORITY_LABELS[priority]}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
