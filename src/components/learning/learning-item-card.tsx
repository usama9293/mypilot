"use client";

import Link from "next/link";
import {
  computeLearningProgress,
  getTargetDateStatus,
} from "@/lib/learning/progress";
import {
  isLearningItemType,
  isLearningStatus,
  LEARNING_STATUS_LABELS,
  LEARNING_TYPE_LABELS,
  type LearningItemRow,
  type LearningStatus,
} from "@/lib/validations/learning";

type LearningItemCardProps = {
  item: LearningItemRow;
  todayIso: string;
  onEdit?: (item: LearningItemRow) => void;
  onDelete?: (item: LearningItemRow) => void;
  isBusy?: boolean;
};

const STATUS_BADGE_CLASSES: Record<LearningStatus, string> = {
  planned:
    "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  active:
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-300",
  paused:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300",
  completed:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300",
};

const TARGET_BADGE_CLASSES = {
  none: "",
  completed: "text-emerald-600 dark:text-emerald-400",
  overdue: "text-red-600 dark:text-red-400",
  today: "text-amber-600 dark:text-amber-400",
  upcoming: "text-zinc-500 dark:text-zinc-400",
} as const;

export function LearningItemCard({
  item,
  todayIso,
  onEdit,
  onDelete,
  isBusy = false,
}: LearningItemCardProps) {
  const status: LearningStatus = isLearningStatus(item.status)
    ? item.status
    : "planned";
  const typeLabel = isLearningItemType(item.item_type)
    ? LEARNING_TYPE_LABELS[item.item_type]
    : "Other";
  const progress = computeLearningProgress(item);
  const targetStatus = getTargetDateStatus(item.target_date, todayIso, status);

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700/80 dark:bg-zinc-800/80 dark:text-zinc-300">
              {typeLabel}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[status]}`}
            >
              {LEARNING_STATUS_LABELS[status]}
            </span>
          </div>

          {targetStatus.label ? (
            <span
              className={`text-xs font-medium ${TARGET_BADGE_CLASSES[targetStatus.state]}`}
              title={
                item.target_date ? `Target date: ${item.target_date}` : undefined
              }
            >
              {targetStatus.label}
            </span>
          ) : null}
        </div>

        <h3 className="mt-3 text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          <Link
            href={`/learning/${item.id}`}
            className="transition-colors hover:text-zinc-600 focus:outline-none focus:underline dark:hover:text-zinc-300"
          >
            {item.title}
          </Link>
        </h3>

        {item.notes ? (
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {item.notes}
          </p>
        ) : null}

        <div className="mt-4 space-y-2">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              {progress.formattedProgress}
            </span>
            {progress.percentage !== null ? (
              <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                {progress.percentage}%
              </span>
            ) : (
              <span className="text-zinc-400 dark:text-zinc-500">
                Open-ended
              </span>
            )}
          </div>

          <div
            role="progressbar"
            aria-label={`${item.title} progress`}
            aria-valuemin={0}
            aria-valuemax={progress.totalUnits ?? 100}
            aria-valuenow={
              progress.totalUnits !== null
                ? Math.min(progress.completedUnits, progress.totalUnits)
                : 0
            }
            aria-valuetext={progress.formattedProgress}
            className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
          >
            {progress.percentage !== null ? (
              <div
                className={`h-full rounded-full transition-all ${
                  status === "completed" || progress.isTargetReached
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : "bg-zinc-900 dark:bg-zinc-100"
                }`}
                style={{ width: `${progress.percentage}%` }}
              />
            ) : (
              <div className="h-full w-full bg-zinc-200/60 dark:bg-zinc-700/40" />
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
        <Link
          href={`/learning/${item.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          Open details
          <svg
            viewBox="0 0 16 16"
            fill="currentColor"
            className="h-3.5 w-3.5"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M6.22 4.22a.75.75 0 0 1 1.06 0l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06L8.94 8 6.22 5.28a.75.75 0 0 1 0-1.06Z"
              clipRule="evenodd"
            />
          </svg>
        </Link>

        <div className="flex items-center gap-1.5">
          {onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(item)}
              disabled={isBusy}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Edit
            </button>
          ) : null}

          {onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(item)}
              disabled={isBusy}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40"
            >
              Delete
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
