"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { deleteTimeBlockAction } from "@/app/actions/calendar";
import { CalendarDayDetail } from "@/components/calendar/calendar-day-detail";
import { CalendarMonthView } from "@/components/calendar/calendar-month-view";
import { CalendarWeekView } from "@/components/calendar/calendar-week-view";
import { DeleteTimeBlockDialog } from "@/components/calendar/delete-time-block-dialog";
import { TimeBlockFormDialog } from "@/components/calendar/time-block-form-dialog";
import {
  addDaysIso,
  addMonthsIso,
  formatMonthYearLabel,
  formatWeekRangeLabel,
  type CalendarView,
} from "@/lib/calendar/dates";
import type {
  CalendarDayBucket,
  CalendarTimeBlockInput,
} from "@/lib/calendar/schedule";

type CalendarWorkspaceProps = {
  view: CalendarView;
  anchorDateIso: string;
  todayIso: string;
  timezone: string;
  weekStartsOn: number;
  rangeStartIso: string;
  rangeEndIso: string;
  days: CalendarDayBucket[];
  daysByIso: Record<string, CalendarDayBucket>;
  moduleErrors: string[];
};

function buildCalendarHref(view: CalendarView, dateIso: string): string {
  return `/calendar?view=${view}&date=${dateIso}`;
}

export function CalendarWorkspace({
  view,
  anchorDateIso,
  todayIso,
  timezone,
  weekStartsOn,
  rangeStartIso,
  rangeEndIso,
  days,
  daysByIso,
  moduleErrors,
}: CalendarWorkspaceProps) {
  const router = useRouter();
  const [selection, setSelection] = useState<{
    anchor: string;
    date: string;
  }>({
    anchor: anchorDateIso,
    date: anchorDateIso,
  });
  const [createDateIso, setCreateDateIso] = useState<string | null>(null);
  const [editingBlock, setEditingBlock] =
    useState<CalendarTimeBlockInput | null>(null);
  const [deletingBlock, setDeletingBlock] =
    useState<CalendarTimeBlockInput | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  const effectiveSelectedIso =
    selection.anchor === anchorDateIso && daysByIso[selection.date]
      ? selection.date
      : anchorDateIso;
  const selectedDay = daysByIso[effectiveSelectedIso] ?? days[0] ?? null;

  const handleOpenCreate = useCallback((dateIso: string) => {
    setFeedback(null);
    setEditingBlock(null);
    setCreateDateIso(dateIso);
  }, []);

  const handleCloseForm = useCallback(() => {
    setCreateDateIso(null);
    setEditingBlock(null);
  }, []);

  const handleMutationSuccess = useCallback(
    (message: string) => {
      setFeedback({ type: "success", message });
      router.refresh();
    },
    [router]
  );

  const handleConfirmDelete = useCallback(() => {
    if (!deletingBlock) return;
    const targetId = deletingBlock.id;
    setFeedback(null);

    startDeleteTransition(async () => {
      const result = await deleteTimeBlockAction({ id: targetId });
      setDeletingBlock(null);
      setFeedback({
        type: result.status === "success" ? "success" : "error",
        message:
          result.message ??
          (result.status === "success"
            ? "Time block deleted."
            : "Unable to delete time block."),
      });
      if (result.status === "success") {
        router.refresh();
      }
    });
  }, [deletingBlock, router]);

  const handleSelectMonthDate = useCallback(
    (dateIso: string, isCurrentMonth: boolean) => {
      setSelection({ anchor: anchorDateIso, date: dateIso });
      const nextUrl = buildCalendarHref("month", dateIso);

      if (!isCurrentMonth) {
        router.push(nextUrl);
        return;
      }

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", nextUrl);
      }
    },
    [anchorDateIso, router]
  );

  const handleSelectWeekDate = useCallback(
    (dateIso: string) => {
      setSelection({ anchor: anchorDateIso, date: dateIso });
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", buildCalendarHref("week", dateIso));
      }
    },
    [anchorDateIso]
  );

  const prevDateIso =
    view === "month"
      ? addMonthsIso(anchorDateIso, -1)
      : addDaysIso(anchorDateIso, -7);
  const nextDateIso =
    view === "month"
      ? addMonthsIso(anchorDateIso, 1)
      : addDaysIso(anchorDateIso, 7);

  const periodLabel =
    view === "month"
      ? formatMonthYearLabel(anchorDateIso)
      : formatWeekRangeLabel(rangeStartIso, rangeEndIso);

  return (
    <div className="space-y-8">
      {/* Page header matching Finance reference */}
      <header className="flex flex-col gap-4 border-b border-[#2a2f38] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#a7b0bc]">
            Planner
          </p>
          <h1 className="mt-1 text-[32px] leading-[1.18] font-semibold tracking-[-0.025em] text-zinc-50">
            Calendar &amp; Planner
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] leading-[1.45] text-[#a7b0bc]">
            View your task deadlines, learning milestones, and scheduled habits
            across months and weeks.
          </p>
        </div>

        {/* Header actions: view switcher + New Time Block */}
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <div
            role="group"
            aria-label="Calendar view"
            className="inline-flex rounded-xl border border-[#2a2f38] bg-[#14161b] p-1"
          >
            <Link
              href={buildCalendarHref("month", effectiveSelectedIso)}
              aria-current={view === "month" ? "page" : undefined}
              className={
                view === "month"
                  ? "rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950"
                  : "rounded-lg px-3.5 py-1.5 text-xs font-medium text-[#a7b0bc] transition-colors hover:bg-[#1b1e24] hover:text-zinc-100"
              }
            >
              Month
            </Link>
            <Link
              href={buildCalendarHref("week", effectiveSelectedIso)}
              aria-current={view === "week" ? "page" : undefined}
              className={
                view === "week"
                  ? "rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950"
                  : "rounded-lg px-3.5 py-1.5 text-xs font-medium text-[#a7b0bc] transition-colors hover:bg-[#1b1e24] hover:text-zinc-100"
              }
            >
              Week
            </Link>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCreate(effectiveSelectedIso)}
            disabled={isDeleting}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 text-sm font-medium text-zinc-950 shadow-xs transition-colors hover:bg-zinc-200 disabled:opacity-50"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
            </svg>
            New time block
          </button>
        </div>
      </header>

      {/* Feedback banner */}
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm ${
            feedback.type === "error"
              ? "border-red-900/60 bg-red-950/40 text-red-200"
              : "border-emerald-900/60 bg-emerald-950/40 text-emerald-200"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="shrink-0 rounded-md p-0.5 opacity-70 transition-opacity hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* Isolated module error notices */}
      {moduleErrors.length > 0 ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-900/60 bg-amber-950/40 px-5 py-3.5 text-sm text-amber-200"
        >
          <p className="font-medium">Some calendar data could not be loaded:</p>
          <ul className="mt-1 list-disc pl-5 text-xs text-amber-200/90">
            {moduleErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Navigation toolbar & legend */}
      <section
        aria-label="Calendar controls"
        className="flex flex-col gap-3 rounded-2xl border border-[#2a2f38] bg-[#14161b] px-4 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1">
            <Link
              href={buildCalendarHref(view, prevDateIso)}
              aria-label={view === "month" ? "Previous month" : "Previous week"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#2a2f38] bg-[#1b1e24] text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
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
            </Link>

            <Link
              href={buildCalendarHref(view, todayIso)}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-[#2a2f38] bg-[#1b1e24] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
            >
              Today
            </Link>

            <Link
              href={buildCalendarHref(view, nextDateIso)}
              aria-label={view === "month" ? "Next month" : "Next week"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#2a2f38] bg-[#1b1e24] text-zinc-200 transition-colors hover:border-[#3d4554] hover:bg-[#21252d]"
            >
              <svg
                viewBox="0 0 16 16"
                fill="currentColor"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M6.22 4.22a.75.75 0 0 1 1.06 0l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.75.75 0 0 1-1.06-1.06L8.94 8 6.22 5.28a.75.75 0 0 1 0-1.06Z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
          </div>

          <h2 className="ml-1 text-base font-semibold tracking-tight text-zinc-50 sm:text-lg">
            {periodLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#a7b0bc]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-amber-400"
            />
            Time blocks
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-sky-400"
            />
            Tasks
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-violet-400"
            />
            Learning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-400"
            />
            Habits
          </span>
          <span className="inline-flex items-center rounded-full border border-[#2a2f38] bg-[#1b1e24] px-2.5 py-0.5 text-[11px] text-[#a7b0bc]">
            {timezone}
          </span>
        </div>
      </section>

      {/* Main calendar view */}
      {view === "month" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <CalendarMonthView
            days={days}
            weekStartsOn={weekStartsOn}
            selectedDateIso={effectiveSelectedIso}
            onSelectDate={handleSelectMonthDate}
          />
          <CalendarDayDetail
            day={selectedDay}
            isBusy={isDeleting}
            onAddTimeBlock={handleOpenCreate}
            onEditTimeBlock={(block) => {
              setFeedback(null);
              setCreateDateIso(null);
              setEditingBlock(block);
            }}
            onDeleteTimeBlock={(block) => {
              setFeedback(null);
              setDeletingBlock(block);
            }}
          />
        </div>
      ) : (
        <div className="space-y-6">
          <CalendarWeekView
            days={days}
            selectedDateIso={effectiveSelectedIso}
            onSelectDate={handleSelectWeekDate}
            onAddTimeBlock={handleOpenCreate}
            onEditTimeBlock={(block) => {
              setFeedback(null);
              setCreateDateIso(null);
              setEditingBlock(block);
            }}
          />
          <CalendarDayDetail
            day={selectedDay}
            isBusy={isDeleting}
            onAddTimeBlock={handleOpenCreate}
            onEditTimeBlock={(block) => {
              setFeedback(null);
              setCreateDateIso(null);
              setEditingBlock(block);
            }}
            onDeleteTimeBlock={(block) => {
              setFeedback(null);
              setDeletingBlock(block);
            }}
          />
        </div>
      )}

      {createDateIso !== null || editingBlock !== null ? (
        <TimeBlockFormDialog
          key={editingBlock?.id ?? `create-${createDateIso}`}
          block={editingBlock}
          defaultDateIso={createDateIso ?? effectiveSelectedIso}
          onClose={handleCloseForm}
          onSuccess={handleMutationSuccess}
        />
      ) : null}

      {deletingBlock ? (
        <DeleteTimeBlockDialog
          block={deletingBlock}
          isDeleting={isDeleting}
          onCancel={() => setDeletingBlock(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </div>
  );
}
