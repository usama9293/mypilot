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
    <article className="rounded-2xl border border-[#2a2f38] bg-[#14161b] p-4 shadow-xs transition-colors hover:border-[#3d4554] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <time
              dateTime={session.session_date}
              className="text-sm font-semibold text-zinc-50"
            >
              {formatReadableSessionDate(session.session_date)}
            </time>

            <span className="inline-flex items-center rounded-full border border-[#2a2f38] bg-[#1b1e24] px-2.5 py-0.5 text-xs font-medium tabular-nums text-zinc-200">
              {formatStudyMinutes(session.minutes)}
            </span>

            {session.units_completed > 0 ? (
              <span className="inline-flex items-center rounded-full border border-emerald-900/60 bg-emerald-950/50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-emerald-300">
                +{session.units_completed.toLocaleString("en-US")}{" "}
                {resolvedUnitLabel}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-[#2a2f38] bg-[#1b1e24] px-2.5 py-0.5 text-xs text-[#a7b0bc]">
                0 {resolvedUnitLabel}
              </span>
            )}
          </div>

          {session.notes ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#a7b0bc]">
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
            className="rounded-lg border border-[#2a2f38] bg-[#1b1e24] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d] disabled:opacity-50"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(session)}
            disabled={isBusy}
            aria-label={`Delete study session from ${session.session_date}`}
            className="rounded-lg border border-[#2a2f38] bg-[#1b1e24] px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:border-red-900/60 hover:bg-red-950/40 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
