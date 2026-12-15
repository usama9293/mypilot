"use client";

import { useState } from "react";
import type { MonthlyTrendPoint } from "@/lib/finance/analytics";
import {
  formatMinorAmount,
  type SupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";

type IncomeExpenseTrendChartProps = {
  currency: SupportedCurrency;
  points: MonthlyTrendPoint[];
  rangeMonths: 6 | 12;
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

export function IncomeExpenseTrendChart({
  currency,
  points,
  rangeMonths,
}: IncomeExpenseTrendChartProps) {
  const defaultSelected = points[points.length - 1]?.monthIso ?? "";
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultSelected);

  const activePoint =
    points.find((p) => p.monthIso === selectedMonth) ??
    points[points.length - 1];

  const activeNetBigInt = activePoint
    ? toExactBigInt(activePoint.netMinor)
    : BigInt(0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[14px] font-semibold text-[#F5F7FA]">
            Income vs Expenses ({rangeMonths} months)
          </p>
          <p className="text-[12px] text-[#A7B0BC]">
            Select or hover any month to inspect exact {currency} totals
          </p>
        </div>

        <div className="flex items-center gap-4 text-[12px] text-[#A7B0BC]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-sm bg-[#34D399]"
            />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-sm bg-[#F87171]"
            />
            Expenses
          </span>
        </div>
      </div>

      {activePoint ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2F38] bg-[#1B1E24] px-4 py-3 text-[13px]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#F5F7FA]">
              {activePoint.fullLabel}
            </span>
            {activePoint.isPartialMonth ? (
              <span className="fin-badge fin-badge-archived">
                Month-to-date
              </span>
            ) : null}
            <span className="text-[#A7B0BC]">
              ({activePoint.transactionCount}{" "}
              {activePoint.transactionCount === "1" ? "tx" : "txs"})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
            <span>
              <span className="text-[#A7B0BC]">In: </span>
              <span className="fin-text-income font-semibold">
                {formatAmountSafe(activePoint.incomeMinor, currency)}
              </span>
            </span>
            <span>
              <span className="text-[#A7B0BC]">Out: </span>
              <span className="fin-text-expense font-semibold">
                {formatAmountSafe(activePoint.expenseMinor, currency)}
              </span>
            </span>
            <span>
              <span className="text-[#A7B0BC]">Net: </span>
              <span
                className={
                  activeNetBigInt > BigInt(0)
                    ? "fin-text-income font-semibold"
                    : activeNetBigInt < BigInt(0)
                      ? "fin-text-expense font-semibold"
                      : "font-semibold text-[#F5F7FA]"
                }
              >
                {formatAmountSafe(activePoint.netMinor, currency)}
              </span>
            </span>
          </div>
        </div>
      ) : null}

      <div className="fin-chart-scroll">
        <div
          className={
            rangeMonths === 12
              ? "fin-chart-bars fin-chart-bars-12"
              : "fin-chart-bars fin-chart-bars-6"
          }
          role="list"
          aria-label={`${currency} ${rangeMonths}-month income vs expenses chart`}
        >
          {points.map((point) => {
            const isActive = activePoint?.monthIso === point.monthIso;
            return (
              <button
                key={point.monthIso}
                type="button"
                role="listitem"
                onClick={() => setSelectedMonth(point.monthIso)}
                onMouseEnter={() => setSelectedMonth(point.monthIso)}
                aria-label={`${point.fullLabel}: Income ${formatAmountSafe(point.incomeMinor, currency)}, Expenses ${formatAmountSafe(point.expenseMinor, currency)}`}
                className={
                  isActive
                    ? "fin-chart-col fin-chart-col-active"
                    : "fin-chart-col"
                }
              >
                <div className="fin-chart-bar-pair">
                  <div
                    className="fin-chart-bar fin-chart-bar-income"
                    style={{
                      height: `${point.incomeBarPercent}%`,
                      opacity: point.incomeBarPercent === 0 ? 0 : 1,
                    }}
                  />
                  <div
                    className="fin-chart-bar fin-chart-bar-expense"
                    style={{
                      height: `${point.expenseBarPercent}%`,
                      opacity: point.expenseBarPercent === 0 ? 0 : 1,
                    }}
                  />
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-[12px] font-medium text-[#F5F7FA]">
                    {point.shortLabel}
                  </span>
                  {point.isPartialMonth ? (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                      MTD
                    </span>
                  ) : (
                    <span className="text-[10px] tabular-nums text-[#A7B0BC]">
                      {point.monthIso.slice(2, 4)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
