"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import {
  deleteLearningItemAction,
  deleteStudySessionAction,
} from "@/app/actions/learning";
import { DeleteLearningItemDialog } from "@/components/learning/delete-learning-item-dialog";
import { DeleteStudySessionDialog } from "@/components/learning/delete-study-session-dialog";
import { LearningItemFormDialog } from "@/components/learning/learning-item-form-dialog";
import {
  LearningEmptyState,
  LearningFeedbackBanner,
} from "@/components/learning/learning-states";
import { StudySessionEntry } from "@/components/learning/study-session-entry";
import { StudySessionFormDialog } from "@/components/learning/study-session-form-dialog";
import {
  computeItemSessionStats,
  computeLearningProgress,
  getTargetDateStatus,
} from "@/lib/learning/progress";
import {
  isLearningItemType,
  isLearningStatus,
  LEARNING_STATUS_LABELS,
  LEARNING_TYPE_LABELS,
  type LearningItemRow,
  type LearningSessionRow,
  type LearningStatus,
} from "@/lib/validations/learning";

type LearningDetailWorkspaceProps = {
  item: LearningItemRow;
  sessions: LearningSessionRow[];
  todayIso: string;
  sessionsLoadError?: string;
};

type FeedbackState = {
  type: "success" | "error";
  message: string;
} | null;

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
  upcoming: "text-zinc-600 dark:text-zinc-400",
} as const;

export function LearningDetailWorkspace({
  item,
  sessions,
  todayIso,
  sessionsLoadError,
}: LearningDetailWorkspaceProps) {
  const router = useRouter();
  const [isEditingItem, setIsEditingItem] = useState(false);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [isCreateSessionOpen, setIsCreateSessionOpen] = useState(false);
  const [editingSession, setEditingSession] =
    useState<LearningSessionRow | null>(null);
  const [deletingSession, setDeletingSession] =
    useState<LearningSessionRow | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isPending, startTransition] = useTransition();

  const status: LearningStatus = isLearningStatus(item.status)
    ? item.status
    : "planned";
  const typeLabel = isLearningItemType(item.item_type)
    ? LEARNING_TYPE_LABELS[item.item_type]
    : "Other";
  const progress = useMemo(() => computeLearningProgress(item), [item]);
  const targetStatus = useMemo(
    () => getTargetDateStatus(item.target_date, todayIso, status),
    [item.target_date, todayIso, status]
  );
  const sessionStats = useMemo(
    () => computeItemSessionStats(sessions),
    [sessions]
  );

  const handleFeedbackSuccess = useCallback((message: string) => {
    setFeedback({ type: "success", message });
  }, []);

  const handleConfirmDeleteItem = useCallback(() => {
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteLearningItemAction({ id: item.id });
      if (result.status === "success") {
        router.push("/learning");
        router.refresh();
        return;
      }
      setIsDeletingItem(false);
      setFeedback({
        type: "error",
        message: result.message ?? "Unable to delete learning item.",
      });
    });
  }, [item.id, router]);

  const handleConfirmDeleteSession = useCallback(() => {
    if (!deletingSession) return;
    const targetId = deletingSession.id;
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteStudySessionAction({ id: targetId });
      setDeletingSession(null);
      setFeedback({
        type: result.status === "success" ? "success" : "error",
        message:
          result.message ??
          (result.status === "success"
            ? "Study session deleted."
            : "Unable to delete study session."),
      });
    });
  }, [deletingSession]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/learning"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <svg
            viewBox="0 0 16 16"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M9.78 4.22a.75.75 0 0 1 0 1.06L7.06 8l2.72 2.72a.75.75 0 1 1-1.06 1.06L5.47 8.53a.75.75 0 0 1 0-1.06l3.25-3.25a.75.75 0 0 1 1.06 0Z"
              clipRule="evenodd"
            />
          </svg>
          Back to Learning
        </Link>
      </div>

      {feedback ? (
        <LearningFeedbackBanner
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700/80 dark:bg-zinc-800/80 dark:text-zinc-300">
                {typeLabel}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[status]}`}
              >
                {LEARNING_STATUS_LABELS[status]}
              </span>
              {targetStatus.label ? (
                <span
                  className={`text-xs font-medium ${TARGET_BADGE_CLASSES[targetStatus.state]}`}
                >
                  {targetStatus.label}
                  {item.target_date ? ` (${item.target_date})` : ""}
                </span>
              ) : null}
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {item.title}
            </h1>

            {item.notes ? (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {item.notes}
              </p>
            ) : null}

            {item.resource_url ? (
              <div className="mt-3">
                <a
                  href={item.resource_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-4 transition-colors hover:decoration-zinc-900 dark:text-zinc-100 dark:decoration-zinc-700 dark:hover:decoration-zinc-100"
                >
                  Open resource
                  <svg
                    viewBox="0 0 16 16"
                    fill="currentColor"
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path d="M6.22 8.72a.75.75 0 0 0 1.06 1.06l5.22-5.22v1.69a.75.75 0 0 0 1.5 0v-3.5a.75.75 0 0 0-.75-.75h-3.5a.75.75 0 0 0 0 1.5h1.69L6.22 8.72Z" />
                    <path d="M3.5 6.75c0-.69.56-1.25 1.25-1.25H7A.75.75 0 0 0 7 4H4.75A2.75 2.75 0 0 0 2 6.75v4.5A2.75 2.75 0 0 0 4.75 14h4.5A2.75 2.75 0 0 0 12 11.25V9a.75.75 0 0 0-1.5 0v2.25c0 .69-.56 1.25-1.25 1.25h-4.5c-.69 0-1.25-.56-1.25-1.25v-4.5Z" />
                  </svg>
                </a>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setIsCreateSessionOpen(true);
              }}
              disabled={isPending}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Log study session
            </button>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setIsEditingItem(true);
              }}
              disabled={isPending}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setIsDeletingItem(true);
              }}
              disabled={isPending}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-red-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40"
            >
              Delete
            </button>
          </div>
        </div>

        <div className="mt-6 space-y-2 border-t border-zinc-100 pt-5 dark:border-zinc-800/80">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              {progress.formattedProgress}
            </span>
            {progress.percentage !== null ? (
              <span className="tabular-nums font-semibold text-zinc-950 dark:text-zinc-50">
                {progress.percentage}%
                {progress.isOverTarget
                  ? " (above target)"
                  : progress.remainingUnits !== null &&
                      progress.remainingUnits > 0
                    ? ` · ${progress.remainingUnits.toLocaleString("en-US")} remaining`
                    : ""}
              </span>
            ) : (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                No fixed target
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
            className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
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
      </section>

      <section
        aria-label="Study statistics"
        className="grid gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Total study time
          </p>
          <p className="mt-2 text-xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {sessionsLoadError ? "—" : sessionStats.formattedTotalTime}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Sessions logged
          </p>
          <p className="mt-2 text-xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {sessionsLoadError ? "—" : sessionStats.sessionCount}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Units from sessions
          </p>
          <p className="mt-2 text-xl font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
            {sessionsLoadError
              ? "—"
              : `${sessionStats.totalLoggedUnits.toLocaleString("en-US")} ${progress.unitLabel}`}
          </p>
        </div>
      </section>

      <section aria-label="Study session history" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Study sessions
          </h2>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setIsCreateSessionOpen(true);
            }}
            disabled={isPending}
            className="rounded-xl border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            + Add session
          </button>
        </div>

        {sessionsLoadError ? (
          <LearningFeedbackBanner type="error" message={sessionsLoadError} />
        ) : sessions.length === 0 ? (
          <LearningEmptyState
            title="No study sessions yet"
            description="Log your first study session to record study time and automatically update your completed units."
            actionLabel="Log study session"
            onAction={() => setIsCreateSessionOpen(true)}
          />
        ) : (
          <div className="space-y-3">
            {sessions.map((session) => (
              <StudySessionEntry
                key={session.id}
                session={session}
                unitLabel={item.unit_label}
                isBusy={isPending}
                onEdit={(target) => {
                  setFeedback(null);
                  setEditingSession(target);
                }}
                onDelete={(target) => {
                  setFeedback(null);
                  setDeletingSession(target);
                }}
              />
            ))}
          </div>
        )}
      </section>

      {isEditingItem ? (
        <LearningItemFormDialog
          key={item.id}
          item={item}
          onClose={() => setIsEditingItem(false)}
          onSuccess={handleFeedbackSuccess}
        />
      ) : null}

      {isDeletingItem ? (
        <DeleteLearningItemDialog
          item={item}
          isDeleting={isPending}
          onCancel={() => setIsDeletingItem(false)}
          onConfirm={handleConfirmDeleteItem}
        />
      ) : null}

      {isCreateSessionOpen || editingSession ? (
        <StudySessionFormDialog
          key={editingSession?.id ?? "create-session"}
          learningItemId={item.id}
          unitLabel={item.unit_label}
          defaultSessionDate={todayIso}
          session={editingSession}
          onClose={() => {
            setIsCreateSessionOpen(false);
            setEditingSession(null);
          }}
          onSuccess={handleFeedbackSuccess}
        />
      ) : null}

      {deletingSession ? (
        <DeleteStudySessionDialog
          session={deletingSession}
          unitLabel={item.unit_label}
          isDeleting={isPending}
          onCancel={() => setDeletingSession(null)}
          onConfirm={handleConfirmDeleteSession}
        />
      ) : null}
    </div>
  );
}
