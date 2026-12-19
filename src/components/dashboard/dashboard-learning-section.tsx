import Link from "next/link";
import { DashboardSectionError } from "@/components/dashboard/dashboard-section-error";
import type { LearningBriefingSection } from "@/lib/dashboard/briefing";
import {
  isLearningItemType,
  LEARNING_TYPE_LABELS,
} from "@/lib/validations/learning";

type DashboardLearningSectionProps = {
  learning: LearningBriefingSection;
};

const TARGET_TEXT_CLASSES = {
  none: "",
  completed: "text-emerald-600 dark:text-emerald-400",
  overdue: "text-red-600 dark:text-red-400",
  today: "text-amber-600 dark:text-amber-400",
  upcoming: "text-zinc-500 dark:text-zinc-400",
} as const;

export function DashboardLearningSection({
  learning,
}: DashboardLearningSectionProps) {
  return (
    <section
      aria-labelledby="dashboard-learning-heading"
      className="flex flex-col rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xs"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2
            id="dashboard-learning-heading"
            className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
          >
            Learning
          </h2>
          {!learning.error ? (
            <p className="mt-0.5 text-xs text-[#a7b0bc]">
              {learning.formattedWeeklyStudyTime} this week ·{" "}
              {learning.weeklySessionCount}{" "}
              {learning.weeklySessionCount === 1 ? "session" : "sessions"}
            </p>
          ) : null}
        </div>
        <Link
          href="/learning"
          className="text-xs font-medium text-[#a7b0bc] transition-colors hover:text-zinc-100"
        >
          Open Learning &rarr;
        </Link>
      </div>

      <div className="mt-4 flex-1">
        {learning.error ? (
          <DashboardSectionError
            title="Unable to load learning progress"
            message={learning.error}
          />
        ) : learning.activeItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2a2f38] bg-[#1b1e24]/60 px-4 py-8 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No active learning items
            </p>
            <p className="mt-1 text-xs text-[#a7b0bc]">
              Mark a course, book, or skill as active in Learning to track
              momentum here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {learning.activeItems.map(({ item, progress, targetStatus }) => {
              const typeLabel = isLearningItemType(item.item_type)
                ? LEARNING_TYPE_LABELS[item.item_type]
                : "Other";

              return (
                <li key={item.id}>
                  <Link
                    href={`/learning/${item.id}`}
                    className="block rounded-xl border border-[#2a2f38] bg-[#1b1e24] p-3.5 transition-colors hover:border-[#3d4554]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-50">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#a7b0bc]">
                          {typeLabel} · {progress.formattedProgress}
                        </p>
                      </div>
                      {targetStatus.label ? (
                        <span
                          className={`shrink-0 text-xs font-medium ${TARGET_TEXT_CLASSES[targetStatus.state]}`}
                        >
                          {targetStatus.label}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2.5 flex items-center gap-2.5">
                      <div
                        role="progressbar"
                        aria-label={`${item.title} progress`}
                        aria-valuemin={0}
                        aria-valuemax={progress.totalUnits ?? 100}
                        aria-valuenow={
                          progress.totalUnits !== null
                            ? Math.min(
                                progress.completedUnits,
                                progress.totalUnits
                              )
                            : 0
                        }
                        aria-valuetext={progress.formattedProgress}
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#14161b]"
                      >
                        {progress.percentage !== null ? (
                          <div
                            className={`h-full rounded-full ${
                              progress.isTargetReached
                                ? "bg-emerald-500 dark:bg-emerald-400"
                                : "bg-zinc-900 dark:bg-zinc-100"
                            }`}
                            style={{ width: `${progress.percentage}%` }}
                          />
                        ) : (
                          <div className="h-full w-full bg-zinc-300/60 dark:bg-zinc-700/50" />
                        )}
                      </div>
                      {progress.percentage !== null ? (
                        <span className="shrink-0 text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
                          {progress.percentage}%
                        </span>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
