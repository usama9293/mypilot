"use client";

import { formatStudyMinutes } from "@/lib/learning/progress";
import {
  DEFAULT_LEARNING_UNIT_LABEL,
  type LearningSessionRow,
} from "@/lib/validations/learning";

type StudySessionEntryProps = {
  session: LearningSessionRow;
  unitLabel?: string;
  isBusy?: boolean;
  onEdit: (session: LearningSessionRow) => void;
  onDelete: (session: LearningSessionRow) => void;
};

function formatReadableSessionDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function StudySessionEntry({
  session,
  unitLabel = DEFAULT_LEARNING_UNIT_LABEL,
  isBusy = false,
  onEdit,
  onDelete,
}: StudySessionEntryProps) {
  const resolvedUnitLabel = unitLabel.trim() || DEFAULT_LEARNING_UNIT_LABEL;

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <time
              dateTime={session.session_date}
              className="text-sm font-semibold text-zinc-950 dark:text-zinc-50"
            >
              {formatReadableSessionDate(session.session_date)}
            </time>

            <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-zinc-700 dark:border-zinc-700/80 dark:bg-zinc-800 dark:text-zinc-200">
              {formatStudyMinutes(session.minutes)}
            </span>

            {session.units_completed > 0 ? (
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                +{session.units_completed.toLocaleString("en-US")}{" "}
                {resolvedUnitLabel}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-zinc-200/80 bg-white px-2.5 py-0.5 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                0 {resolvedUnitLabel}
              </span>
            )}
          </div>

          {session.notes ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {session.notes}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(session)}
            disabled={isBusy}
            aria-label={`Edit study session from ${session.session_date}`}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(session)}
            disabled={isBusy}
            aria-label={`Delete study session from ${session.session_date}`}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
