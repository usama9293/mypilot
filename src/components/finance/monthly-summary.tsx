"use client";

import {
  formatMinorAmount,
  isSupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";
import {
  computeExactSharePercent,
  formatMonthLabel,
  groupCategoryTotalsByCurrency,
  type MonthlyCategoryTotalData,
  type MonthlyCurrencyTotalData,
  parseSignedIntegerString,
  shiftMonthIso,
} from "@/lib/finance/reporting";
import {
  isTransactionCategory,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

type MonthlySummaryProps = {
  monthIso: string;
  currencyTotals: MonthlyCurrencyTotalData[];
  categoryTotals: MonthlyCategoryTotalData[];
  currencyError?: string;
  categoryError?: string;
  onMonthChange: (nextMonthIso: string) => void;
};

function formatAmountSafe(minorStr: string, currency: string): string {
  if (!isSupportedCurrency(currency)) {
    return `${currency} ${minorStr}`;
  }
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

export function MonthlySummary({
  monthIso,
  currencyTotals,
  categoryTotals,
  currencyError,
  categoryError,
  onMonthChange,
}: MonthlySummaryProps) {
  const categoriesByCurrency = groupCategoryTotalsByCurrency(categoryTotals);
  const monthLabel = formatMonthLabel(monthIso);

  return (
    <section aria-labelledby="monthly-summary-heading" className="fin-section">
      <div className="fin-section-header">
        <div>
          <h2 id="monthly-summary-heading" className="fin-section-title">
            Monthly overview · {monthLabel}
          </h2>
          <p className="fin-section-subtitle">
            Income, expenses, and net cash flow grouped by currency
          </p>
        </div>

        <div className="fin-month-switcher">
          <button
            type="button"
            onClick={() => onMonthChange(shiftMonthIso(monthIso, -1))}
            aria-label="Previous month"
            className="fin-icon-btn"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
                clipRule="evenodd"
              />
            </svg>
          </button>

          <input
            type="month"
            aria-label="Select month"
            value={monthIso}
            onChange={(event) => {
              if (event.target.value) {
                onMonthChange(event.target.value);
              }
            }}
            className="fin-month-inline-input"
          />

          <button
            type="button"
            onClick={() => onMonthChange(shiftMonthIso(monthIso, 1))}
            aria-label="Next month"
            className="fin-icon-btn"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>
      </div>

      {currencyError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          <span>{currencyError}</span>
        </div>
      ) : currencyTotals.length === 0 ? (
        <div className="space-y-3">
          {categoryError ? (
            <div role="alert" className="fin-alert fin-alert-warning">
              <span>{categoryError}</span>
            </div>
          ) : null}
          <div className="fin-empty">
            <p className="text-[15px] font-medium text-[#F5F7FA]">
              No cash flow activity in {monthLabel}
            </p>
            <p className="mt-1 text-[14px] text-[#A7B0BC]">
              Record an income or expense transaction to see monthly KPI totals
              and category breakdowns.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {currencyTotals.map((row) => {
            const netBigInt = getSignedBigIntSafe(row.netMinor);
            const netValueClass =
              netBigInt !== null && netBigInt > BigInt(0)
                ? "fin-kpi-value fin-text-income"
                : netBigInt !== null && netBigInt < BigInt(0)
                  ? "fin-kpi-value fin-text-expense"
                  : "fin-kpi-value";
            const currencyCategories = categoriesByCurrency[row.currency] ?? [];
            const txLabel =
              row.transactionCount === "1" ? "transaction" : "transactions";

            return (
              <div key={row.currency} className="fin-card p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="fin-badge-currency">{row.currency}</span>
                    <span className="text-[14px] text-[#A7B0BC]">
                      Monthly summary
                    </span>
                  </div>
                  <span className="text-[13px] tabular-nums text-[#A7B0BC]">
                    {row.transactionCount} {txLabel}
                  </span>
                </div>

                <div className="fin-kpi-grid">
                  <div className="fin-kpi-card">
                    <div className="flex items-center justify-between gap-2">
                      <p className="fin-kpi-label">Total Income</p>
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-[#34D399]"
                      />
                    </div>
                    <p className="fin-kpi-value fin-text-income">
                      {formatAmountSafe(row.totalIncomeMinor, row.currency)}
                    </p>
                  </div>

                  <div className="fin-kpi-card">
                    <div className="flex items-center justify-between gap-2">
                      <p className="fin-kpi-label">Total Expenses</p>
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-[#F87171]"
                      />
                    </div>
                    <p className="fin-kpi-value fin-text-expense">
                      {formatAmountSafe(row.totalExpenseMinor, row.currency)}
                    </p>
                  </div>

                  <div className="fin-kpi-card">
                    <div className="flex items-center justify-between gap-2">
                      <p className="fin-kpi-label">Net Balance</p>
                      <span
                        aria-hidden="true"
                        className={
                          netBigInt !== null && netBigInt > BigInt(0)
                            ? "h-2 w-2 rounded-full bg-[#34D399]"
                            : netBigInt !== null && netBigInt < BigInt(0)
                              ? "h-2 w-2 rounded-full bg-[#F87171]"
                              : "h-2 w-2 rounded-full bg-[#A7B0BC]"
                        }
                      />
                    </div>
                    <p className={netValueClass}>
                      {formatAmountSafe(row.netMinor, row.currency)}
                    </p>
                  </div>
                </div>

                {categoryError ? (
                  <div role="alert" className="fin-alert fin-alert-warning mt-4">
                    <span>{categoryError}</span>
                  </div>
                ) : currencyCategories.length > 0 ? (
                  <div className="mt-5 border-t border-[#20242C] pt-4">
                    <p className="mb-3 text-[13px] font-medium uppercase tracking-wider text-[#A7B0BC]">
                      Expense breakdown ({row.currency})
                    </p>
                    <div className="fin-category-grid">
                      {currencyCategories.map((cat) => {
                        const sharePct = computeExactSharePercent(
                          cat.totalExpenseMinor,
                          row.totalExpenseMinor
                        );
                        return (
                          <div
                            key={`${row.currency}-${cat.category}`}
                            className="space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[14px]">
                              <span className="font-medium text-[#F5F7FA]">
                                {getCategoryLabel(cat.category)}
                                <span className="ml-1.5 text-[13px] font-normal text-[#A7B0BC]">
                                  ({cat.transactionCount})
                                </span>
                              </span>
                              <span className="font-medium tabular-nums text-[#F5F7FA]">
                                {formatAmountSafe(
                                  cat.totalExpenseMinor,
                                  row.currency
                                )}{" "}
                                <span className="text-[13px] font-normal text-[#A7B0BC]">
                                  · {sharePct}%
                                </span>
                              </span>
                            </div>
                            <div className="fin-progress-track">
                              <div
                                className="fin-progress-fill"
                                style={{ width: `${sharePct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
