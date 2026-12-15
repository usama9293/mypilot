"use client";

import type { CurrencyAnalyticsReport } from "@/lib/finance/analytics";
import {
  formatMinorAmount,
  type SupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";
import { formatMonthLabel } from "@/lib/finance/reporting";
import {
  isTransactionCategory,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

type SpendingInsightsProps = {
  report: CurrencyAnalyticsReport;
  rangeMonths: 6 | 12;
  trendsUnavailable: boolean;
  categoryError?: string;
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

function getCategoryLabel(category: string): string {
  return isTransactionCategory(category)
    ? TRANSACTION_CATEGORY_LABELS[category]
    : category;
}

export function SpendingInsights({
  report,
  rangeMonths,
  trendsUnavailable,
  categoryError,
}: SpendingInsightsProps) {
  const { currency, momComparison, averageSpending } = report;
  const netBigInt = toExactBigInt(report.netCashFlowMinor);
  const momDeltaBigInt = toExactBigInt(momComparison.deltaMinor);

  const netValueClass =
    netBigInt > BigInt(0)
      ? "fin-kpi-value fin-text-income"
      : netBigInt < BigInt(0)
        ? "fin-kpi-value fin-text-expense"
        : "fin-kpi-value";

  const momValueClass =
    momComparison.status === "new_spending"
      ? "fin-kpi-value fin-text-amber"
      : momDeltaBigInt > BigInt(0)
        ? "fin-kpi-value fin-text-expense"
        : momDeltaBigInt < BigInt(0)
          ? "fin-kpi-value fin-text-income"
          : "fin-kpi-value";

  const savingsClass =
    report.savingsRateLabel === null
      ? "fin-kpi-value text-[#A7B0BC]"
      : report.savingsRateLabel.startsWith("-")
        ? "fin-kpi-value fin-text-expense"
        : "fin-kpi-value fin-text-income";

  const anchorLabel = formatMonthLabel(momComparison.currentMonthIso);
  const prevLabel = formatMonthLabel(momComparison.previousMonthIso);

  return (
    <div className="space-y-5">
      {!trendsUnavailable ? (
        <div className="fin-budget-kpi-grid">
          <div className="fin-kpi-card">
            <p className="fin-kpi-label">Net Cash Flow ({rangeMonths}m)</p>
            <p className={netValueClass}>
              {formatAmountSafe(report.netCashFlowMinor, currency)}
            </p>
            <p className="mt-2 text-[12px] tabular-nums text-[#A7B0BC]">
              In: {formatAmountSafe(report.totalIncomeMinor, currency)} · Out:{" "}
              {formatAmountSafe(report.totalExpenseMinor, currency)}
            </p>
          </div>

          <div className="fin-kpi-card">
            <p className="fin-kpi-label">Savings Rate ({rangeMonths}m)</p>
            <p className={savingsClass}>
              {report.savingsRateLabel ?? "N/A"}
            </p>
            <p className="mt-2 text-[12px] text-[#A7B0BC]">
              {report.savingsRateLabel === null
                ? "No income recorded in this period"
                : "Net cash flow as % of period income"}
            </p>
          </div>

          <div className="fin-kpi-card">
            <p className="fin-kpi-label">
              MoM Spending{" "}
              {momComparison.isCurrentPartial ? "(MTD)" : ""}
            </p>
            <p className={momValueClass}>{momComparison.deltaPercentLabel}</p>
            <p className="mt-2 text-[12px] tabular-nums text-[#A7B0BC]">
              {anchorLabel}
              {momComparison.isCurrentPartial ? " (MTD)" : ""}:{" "}
              {formatAmountSafe(momComparison.currentExpenseMinor, currency)} vs{" "}
              {prevLabel}:{" "}
              {formatAmountSafe(momComparison.previousExpenseMinor, currency)}
            </p>
          </div>

          <div className="fin-kpi-card">
            <p className="fin-kpi-label">
              {averageSpending.completedMonthsCount > 0
                ? `Avg Monthly Spend (${averageSpending.completedMonthsCount} completed ${averageSpending.completedMonthsCount === 1 ? "mo" : "mos"})`
                : "Avg Monthly Spend"}
            </p>
            <p className="fin-kpi-value">
              {averageSpending.averageCompletedMonthlyMinor !== null
                ? formatAmountSafe(
                    averageSpending.averageCompletedMonthlyMinor,
                    currency
                  )
                : "No completed mos"}
            </p>
            <p className="mt-2 text-[12px] tabular-nums text-[#A7B0BC]">
              {averageSpending.hasPartialCurrentMonth &&
              averageSpending.currentMonthToDateMinor !== null
                ? `${formatMonthLabel(averageSpending.currentMonthIso)} (MTD): ${formatAmountSafe(averageSpending.currentMonthToDateMinor, currency)}`
                : "Completed months only (partial months excluded)"}
            </p>
          </div>
        </div>
      ) : null}

      <div className="border-t border-[#20242C] pt-5">
        {categoryError ? (
          <div role="alert" className="fin-alert fin-alert-warning">
            <span>{categoryError}</span>
          </div>
        ) : report.categoryBreakdown.length === 0 ? (
          <p className="text-[14px] text-[#A7B0BC]">
            No expense transactions recorded in {currency} during this{" "}
            {rangeMonths}-month period.
          </p>
        ) : (
          <div className="space-y-5">
            <div>
              <p className="mb-3 text-[13px] font-medium uppercase tracking-wider text-[#A7B0BC]">
                Highest Spending Categories ({currency})
              </p>
              <div className="fin-top3-grid">
                {report.topCategories.map((cat, idx) => (
                  <div
                    key={`${currency}-top-${cat.category}`}
                    className="rounded-xl border border-[#2A2F38] bg-[#1B1E24] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold uppercase tracking-wider text-[#A7B0BC]">
                        #{idx + 1} · {getCategoryLabel(cat.category)}
                      </span>
                      <span className="fin-badge fin-badge-expense">
                        {cat.sharePercentLabel}
                      </span>
                    </div>
                    <p className="mt-2 text-[20px] font-semibold tabular-nums text-[#F5F7FA]">
                      {formatAmountSafe(cat.totalExpenseMinor, currency)}
                    </p>
                    <p className="mt-1 text-[12px] tabular-nums text-[#A7B0BC]">
                      {cat.transactionCount}{" "}
                      {cat.transactionCount === "1"
                        ? "expense"
                        : "expenses"}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-3 text-[13px] font-medium uppercase tracking-wider text-[#A7B0BC]">
                Full Expense Category Breakdown ({currency})
              </p>
              <div className="fin-category-grid">
                {report.categoryBreakdown.map((cat) => (
                  <div
                    key={`${currency}-cat-${cat.category}`}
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
                        {formatAmountSafe(cat.totalExpenseMinor, currency)}{" "}
                        <span className="text-[13px] font-normal text-[#A7B0BC]">
                          · {cat.sharePercentLabel}
                        </span>
                      </span>
                    </div>
                    <div className="fin-progress-track">
                      <div
                        className="fin-progress-fill"
                        style={{ width: `${cat.barWidthPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
