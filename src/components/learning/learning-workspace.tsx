"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { deleteLearningItemAction } from "@/app/actions/learning";
import { DeleteLearningItemDialog } from "@/components/learning/delete-learning-item-dialog";
import { LearningItemCard } from "@/components/learning/learning-item-card";
import { LearningItemFormDialog } from "@/components/learning/learning-item-form-dialog";
import {
  LearningEmptyState,
  LearningFeedbackBanner,
} from "@/components/learning/learning-states";
import {
  computeLearningOverviewStats,
  formatStudyMinutes,
} from "@/lib/learning/progress";
import {
  LEARNING_FILTERS,
  LEARNING_ITEM_TYPES,
  LEARNING_STATUS_LABELS,
  LEARNING_TYPE_LABELS,
  type LearningFilter,
  type LearningItemRow,
  type LearningItemType,
} from "@/lib/validations/learning";

type LearningWorkspaceProps = {
  items: LearningItemRow[];
  totalStudyMinutes: number;
  todayIso: string;
  loadError?: string;
  sessionsLoadError?: string;
};

type FeedbackState = {
  type: "success" | "error";
  message: string;
} | null;

type TypeFilter = "all" | LearningItemType;

const FILTER_LABELS: Record<LearningFilter, string> = {
  all: "All",
  planned: LEARNING_STATUS_LABELS.planned,
  active: LEARNING_STATUS_LABELS.active,
  paused: LEARNING_STATUS_LABELS.paused,
  completed: LEARNING_STATUS_LABELS.completed,
};

export function LearningWorkspace({
  items,
  totalStudyMinutes,
  todayIso,
  loadError,
  sessionsLoadError,
}: LearningWorkspaceProps) {
  const [statusFilter, setStatusFilter] = useState<LearningFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<LearningItemRow | null>(null);
  const [deletingItem, setDeletingItem] = useState<LearningItemRow | null>(
    null
  );
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [isPending, startTransition] = useTransition();

  const overview = useMemo(
    () => computeLearningOverviewStats(items),
    [items]
  );

  const statusCounts = useMemo<Record<LearningFilter, number>>(
    () => ({
      all: overview.totalItems,
      planned: overview.plannedCount,
      active: overview.activeCount,
      paused: overview.pausedCount,
      completed: overview.completedCount,
    }),
    [overview]
  );

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (typeFilter !== "all" && item.item_type !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [items, statusFilter, typeFilter]);

  const handleCloseForm = useCallback(() => {
    setIsCreateOpen(false);
    setEditingItem(null);
  }, []);

  const handleFormSuccess = useCallback((message: string) => {
    setFeedback({ type: "success", message });
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!deletingItem) return;
    const targetId = deletingItem.id;
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteLearningItemAction({ id: targetId });
      setDeletingItem(null);
      setFeedback({
        type: result.status === "success" ? "success" : "error",
        message:
          result.message ??
          (result.status === "success"
            ? "Learning item deleted."
            : "Unable to delete learning item."),
      });
    });
  }, [deletingItem]);

  const hasActiveFilters = statusFilter !== "all" || typeFilter !== "all";

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-[#2a2f38] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#a7b0bc]">
            Learning
          </p>
          <h1 className="mt-1 text-[32px] leading-[1.18] font-semibold tracking-[-0.025em] text-zinc-50">
            Learning
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] leading-[1.45] text-[#a7b0bc]">
            Track courses, books, skills, and study sessions in one place.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setIsCreateOpen(true);
          }}
          className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl bg-zinc-100 px-4 text-sm font-medium text-zinc-950 shadow-xs transition-colors hover:bg-zinc-200 md:self-auto"
        >
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
          </svg>
          New learning item
        </button>
      </header>

      {loadError ? (
        <LearningFeedbackBanner type="error" message={loadError} />
      ) : null}

      {sessionsLoadError ? (
        <LearningFeedbackBanner type="error" message={sessionsLoadError} />
      ) : null}

      {feedback ? (
        <LearningFeedbackBanner
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      <section
        aria-label="Learning summary"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-2xl border border-[#2a2f38] bg-[#14161b] p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-[#a7b0bc]">
            Total items
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-50">
            {overview.totalItems}
          </p>
        </div>

        <div className="rounded-2xl border border-[#2a2f38] bg-[#14161b] p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-[#a7b0bc]">
            Active
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-sky-400">
            {overview.activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#2a2f38] bg-[#14161b] p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-[#a7b0bc]">
            Completed
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-emerald-400">
            {overview.completedCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#2a2f38] bg-[#14161b] p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-[#a7b0bc]">
            Study time
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-50">
            {sessionsLoadError ? "—" : formatStudyMinutes(totalStudyMinutes)}
          </p>
        </div>
      </section>

      <section
        aria-label="Filter learning items"
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div
          role="tablist"
          aria-label="Filter by status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {LEARNING_FILTERS.map((filter) => {
            const isSelected = statusFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setStatusFilter(filter)}
                className={
                  isSelected
                    ? "inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950"
                    : "inline-flex items-center gap-1.5 rounded-xl border border-[#2a2f38] bg-[#14161b] px-3 py-1.5 text-xs font-medium text-[#a7b0bc] transition-colors hover:border-[#3d4554] hover:bg-[#1b1e24] hover:text-zinc-100"
                }
              >
                <span>{FILTER_LABELS[filter]}</span>
                <span
                  className={
                    isSelected
                      ? "rounded-full bg-zinc-950/15 px-1.5 py-0.5 text-[11px] tabular-nums"
                      : "rounded-full bg-[#1b1e24] px-1.5 py-0.5 text-[11px] tabular-nums text-[#a7b0bc]"
                  }
                >
                  {statusCounts[filter]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="learning-type-filter"
            className="text-xs font-medium text-[#a7b0bc]"
          >
            Type
          </label>
          <select
            id="learning-type-filter"
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(event.target.value as TypeFilter)
            }
            className="rounded-xl border border-[#2a2f38] bg-[#14161b] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#3d4554] focus:border-zinc-300 focus:outline-none focus:ring-2 focus:ring-zinc-100/10"
          >
            <option value="all">All types</option>
            {LEARNING_ITEM_TYPES.map((itemType) => (
              <option key={itemType} value={itemType}>
                {LEARNING_TYPE_LABELS[itemType]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {visibleItems.length === 0 ? (
        hasActiveFilters ? (
          <LearningEmptyState
            title="No matching learning items"
            description="No learning items match your current status and type filters."
            actionLabel="Clear filters"
            onAction={() => {
              setStatusFilter("all");
              setTypeFilter("all");
            }}
          />
        ) : (
          <LearningEmptyState
            title="No learning items yet"
            description="Create your first course, book, skill, or study goal to track progress and log study sessions."
            actionLabel="New learning item"
            onAction={() => setIsCreateOpen(true)}
          />
        )
      ) : (
        <section
          aria-label="Learning items"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {visibleItems.map((item) => (
            <LearningItemCard
              key={item.id}
              item={item}
              todayIso={todayIso}
              isBusy={isPending}
              onEdit={(target) => {
                setFeedback(null);
                setEditingItem(target);
              }}
              onDelete={(target) => {
                setFeedback(null);
                setDeletingItem(target);
              }}
            />
          ))}
        </section>
      )}

      {isCreateOpen || editingItem ? (
        <LearningItemFormDialog
          key={editingItem?.id ?? "create"}
          item={editingItem}
          onClose={handleCloseForm}
          onSuccess={handleFormSuccess}
        />
      ) : null}

      {deletingItem ? (
        <DeleteLearningItemDialog
          item={deletingItem}
          isDeleting={isPending}
          onCancel={() => setDeletingItem(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </div>
  );
}
