"use client";

import { useMemo, useState, useTransition } from "react";
import { deleteBudgetAction } from "@/app/actions/finance";
import { BudgetFormDialog } from "@/components/finance/budget-form-dialog";
import { DeleteBudgetDialog } from "@/components/finance/delete-budget-dialog";
import {
  formatMinorAmount,
  isSupportedCurrency,
  type SupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";
import {
  type BudgetHealthStatus,
  buildMonthlyBudgetSummaries,
  formatMonthLabel,
  type MonthlyCategoryTotalData,
  parseSignedIntegerString,
} from "@/lib/finance/reporting";
import {
  type FinanceBudgetRow,
  isTransactionCategory,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

type BudgetsWorkspaceProps = {
  budgets: FinanceBudgetRow[];
  categoryTotals: MonthlyCategoryTotalData[];
  monthIso: string;
  defaultCurrency: SupportedCurrency;
  loadError?: string;
  spendingError?: string;
};

type FeedbackBanner = {
  type: "success" | "error";
  message: string;
};

function formatAmountSafe(
  minorStr: string,
  currency: SupportedCurrency
): string {
  try {
    return formatMinorAmount(minorStr, currency);
  } catch {
    return `${currency} —`;
  }
}

function getSignedBigIntSafe(value: string): bigint | null {
  const normalized = parseSignedIntegerString(value);
  if (normalized === null) return null;
  try {
    return toExactBigInt(normalized);
  } catch {
    return null;
  }
}

function getCategoryLabel(category: string): string {
  return isTransactionCategory(category)
    ? TRANSACTION_CATEGORY_LABELS[category]
    : category;
}

function getStatusBadgeMeta(status: BudgetHealthStatus): {
  label: string;
  badgeClass: string;
  fillClass: string;
} {
  switch (status) {
    case "over":
      return {
        label: "Over budget",
        badgeClass: "fin-badge fin-badge-expense",
        fillClass: "fin-progress-fill-over",
      };
    case "warning":
      return {
        label: "80%+ used",
        badgeClass: "fin-badge fin-badge-archived",
        fillClass: "fin-progress-fill-warn",
      };
    case "unavailable":
      return {
        label: "Spending unavailable",
        badgeClass: "fin-badge fin-badge-archived",
        fillClass: "fin-progress-fill-warn",
      };
    case "on_track":
    default:
      return {
        label: "On track",
        badgeClass: "fin-badge fin-badge-income",
        fillClass: "fin-progress-fill-ok",
      };
  }
}

export function BudgetsWorkspace({
  budgets,
  categoryTotals,
  monthIso,
  defaultCurrency,
  loadError,
  spendingError,
}: BudgetsWorkspaceProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<FinanceBudgetRow | null>(
    null
  );
  const [budgetToDelete, setBudgetToDelete] =
    useState<FinanceBudgetRow | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [busyBudgetId, setBusyBudgetId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isSpendingUnavailable = Boolean(spendingError);
  const summaries = useMemo(
    () =>
      buildMonthlyBudgetSummaries(
        budgets,
        categoryTotals,
        isSpendingUnavailable
      ),
    [budgets, categoryTotals, isSpendingUnavailable]
  );

  const monthLabel = formatMonthLabel(monthIso);

  function handleConfirmDelete() {
    if (!budgetToDelete) return;
    const target = budgetToDelete;
    setBusyBudgetId(target.id);
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteBudgetAction({ id: target.id });
      setBusyBudgetId(null);
      setBudgetToDelete(null);

      if (result.status === "error") {
        setFeedback({
          type: "error",
          message: result.message ?? "Unable to delete budget.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: result.message ?? "Budget deleted.",
      });
    });
  }

  return (
    <section aria-labelledby="budgets-heading" className="fin-section">
      <div className="fin-section-header">
        <div>
          <h2 id="budgets-heading" className="fin-section-title">
            Monthly budgets · {monthLabel}
          </h2>
          <p className="fin-section-subtitle">
            Category spending limits separated by currency (expense transactions
            only)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingBudget(null);
            setIsFormOpen(true);
          }}
          className="fin-btn fin-btn-secondary"
        >
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
          </svg>
          Set Budget
        </button>
      </div>

      {loadError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          <span>{loadError}</span>
        </div>
      ) : null}

      {spendingError ? (
        <div role="alert" className="fin-alert fin-alert-warning">
          <span>
            Spending data unavailable ({spendingError}) Configured budget limits
            remain visible, but actual spent, remaining, and unbudgeted totals
            are paused until spending data can be loaded.
          </span>
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "fin-alert fin-alert-error"
              : "fin-alert fin-alert-success"
          }
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="fin-icon-btn"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
      ) : null}

      {!loadError && summaries.length === 0 ? (
        <div className="fin-empty">
          <p className="text-[15px] font-medium text-[#F5F7FA]">
            No budgets set for {monthLabel}
          </p>
          <p className="mt-1 text-[14px] text-[#A7B0BC]">
            Create a category budget to track monthly spending limits, 80%
            alerts, and unbudgeted expenses.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingBudget(null);
              setIsFormOpen(true);
            }}
            className="fin-btn fin-btn-secondary mt-4"
          >
            Set Budget
          </button>
        </div>
      ) : null}

      {summaries.length > 0 ? (
        <div className="flex flex-col gap-4">
          {summaries.map((summary) => {
            const remainingBigInt =
              summary.remainingBudgetMinor !== null
                ? getSignedBigIntSafe(summary.remainingBudgetMinor)
                : null;
            const unbudgetedBigInt =
              summary.unbudgetedSpendingMinor !== null
                ? getSignedBigIntSafe(summary.unbudgetedSpendingMinor)
                : null;

            const remainingClass =
              remainingBigInt === null
                ? "fin-kpi-value fin-text-amber"
                : remainingBigInt < BigInt(0)
                  ? "fin-kpi-value fin-text-expense"
                  : "fin-kpi-value fin-text-income";

            const unbudgetedClass =
              unbudgetedBigInt === null
                ? "fin-kpi-value fin-text-amber"
                : unbudgetedBigInt > BigInt(0)
                  ? "fin-kpi-value fin-text-amber"
                  : "fin-kpi-value";

            return (
              <div key={summary.currency} className="fin-card p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="fin-badge-currency">
                      {summary.currency}
                    </span>
                    <span className="text-[14px] text-[#A7B0BC]">
                      {summary.items.length}{" "}
                      {summary.items.length === 1
                        ? "budgeted category"
                        : "budgeted categories"}
                    </span>
                  </div>
                </div>

                <div className="fin-budget-kpi-grid">
                  <div className="fin-kpi-card">
                    <p className="fin-kpi-label">Total Budget</p>
                    <p className="fin-kpi-value">
                      {formatAmountSafe(
                        summary.totalBudgetMinor,
                        summary.currency
                      )}
                    </p>
                  </div>

                  <div className="fin-kpi-card">
                    <p className="fin-kpi-label">Spent Against Budgets</p>
                    <p
                      className={
                        summary.spentAgainstBudgetsMinor === null
                          ? "fin-kpi-value fin-text-amber"
                          : "fin-kpi-value"
                      }
                    >
                      {summary.spentAgainstBudgetsMinor === null
                        ? "Unavailable"
                        : formatAmountSafe(
                            summary.spentAgainstBudgetsMinor,
                            summary.currency
                          )}
                    </p>
                  </div>

                  <div className="fin-kpi-card">
                    <p className="fin-kpi-label">Remaining</p>
                    <p className={remainingClass}>
                      {summary.remainingBudgetMinor === null
                        ? "Unavailable"
                        : formatAmountSafe(
                            summary.remainingBudgetMinor,
                            summary.currency
                          )}
                    </p>
                  </div>

                  <div className="fin-kpi-card">
                    <p className="fin-kpi-label">Unbudgeted Spending</p>
                    <p className={unbudgetedClass}>
                      {summary.unbudgetedSpendingMinor === null
                        ? "Unavailable"
                        : formatAmountSafe(
                            summary.unbudgetedSpendingMinor,
                            summary.currency
                          )}
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-[#20242C] pt-4">
                  <p className="mb-3 text-[13px] font-medium uppercase tracking-wider text-[#A7B0BC]">
                    Category budgets ({summary.currency})
                  </p>

                  <div className="fin-category-grid">
                    {summary.items.map((item) => {
                      const meta = getStatusBadgeMeta(item.status);
                      const isRowBusy =
                        isPending && busyBudgetId === item.budget.id;
                      const remainingVal =
                        item.remainingMinor !== null
                          ? getSignedBigIntSafe(item.remainingMinor)
                          : null;
                      const absOverStr =
                        remainingVal !== null && remainingVal < BigInt(0)
                          ? (-remainingVal).toString()
                          : null;

                      return (
                        <div
                          key={item.budget.id}
                          className="rounded-xl border border-[#20242C] bg-[#1B1E24]/70 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[15px] font-semibold text-[#F5F7FA]">
                                {getCategoryLabel(item.category)}
                              </span>
                              <span className={meta.badgeClass}>
                                {meta.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBudget(item.budget);
                                  setIsFormOpen(true);
                                }}
                                disabled={isRowBusy}
                                className="fin-btn fin-btn-secondary fin-btn-sm"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setBudgetToDelete(item.budget)}
                                disabled={isRowBusy}
                                className="fin-btn fin-btn-danger-ghost fin-btn-sm"
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
                            <span className="font-medium tabular-nums text-[#F5F7FA]">
                              {item.spentMinor === null ? (
                                <span className="fin-text-amber">
                                  Spending unavailable
                                </span>
                              ) : (
                                formatAmountSafe(
                                  item.spentMinor,
                                  item.currency
                                )
                              )}{" "}
                              <span className="font-normal text-[#A7B0BC]">
                                /{" "}
                                {formatAmountSafe(
                                  item.budgetMinor,
                                  item.currency
                                )}
                              </span>
                            </span>

                            <span className="text-[13px] font-medium tabular-nums text-[#A7B0BC]">
                              {item.percentUsed === null
                                ? "—"
                                : `${item.percentUsed}%`}
                            </span>
                          </div>

                          <div className="fin-progress-track mt-2">
                            <div
                              className={meta.fillClass}
                              style={{ width: `${item.barWidthPercent}%` }}
                            />
                          </div>

                          <p className="mt-2 text-[13px] tabular-nums text-[#A7B0BC]">
                            {item.remainingMinor === null ? (
                              <span className="fin-text-amber">
                                Remaining unavailable
                              </span>
                            ) : absOverStr !== null ? (
                              <span className="fin-text-expense font-medium">
                                Over by{" "}
                                {formatAmountSafe(absOverStr, item.currency)}
                              </span>
                            ) : (
                              <span>
                                Remaining:{" "}
                                <span className="font-medium text-[#F5F7FA]">
                                  {formatAmountSafe(
                                    item.remainingMinor,
                                    item.currency
                                  )}
                                </span>
                              </span>
                            )}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {summary.unbudgetedCategories.length > 0 ? (
                  <div className="mt-4 border-t border-[#20242C] pt-3">
                    <p className="text-[13px] text-[#A7B0BC]">
                      <span className="fin-text-amber font-medium">
                        Unbudgeted {summary.currency} categories:
                      </span>{" "}
                      {summary.unbudgetedCategories
                        .map((cat) => {
                          const amt = isSupportedCurrency(cat.currency)
                            ? formatAmountSafe(
                                cat.totalExpenseMinor,
                                cat.currency
                              )
                            : `${cat.currency} ${cat.totalExpenseMinor}`;
                          return `${getCategoryLabel(cat.category)} (${amt})`;
                        })
                        .join(", ")}
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {isFormOpen ? (
        <BudgetFormDialog
          key={editingBudget ? editingBudget.id : `create-budget-${monthIso}`}
          budget={editingBudget}
          defaultMonthIso={monthIso}
          defaultCurrency={defaultCurrency}
          onClose={() => {
            setIsFormOpen(false);
            setEditingBudget(null);
          }}
          onSuccess={(message) => {
            setFeedback({ type: "success", message });
          }}
        />
      ) : null}

      {budgetToDelete ? (
        <DeleteBudgetDialog
          budget={budgetToDelete}
          isDeleting={isPending && busyBudgetId === budgetToDelete.id}
          onCancel={() => setBudgetToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </section>
  );
}
