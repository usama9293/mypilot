"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CsvExportDialog } from "@/components/finance/csv-export-dialog";
import { IncomeExpenseTrendChart } from "@/components/finance/income-expense-trend-chart";
import { SpendingInsights } from "@/components/finance/spending-insights";
import type {
  AnalyticsRangeKey,
  AnalyticsWindowBounds,
  CurrencyAnalyticsReport,
} from "@/lib/finance/analytics";
import { formatMonthLabel, shiftMonthIso } from "@/lib/finance/reporting";
import type { FinanceAccountRow } from "@/lib/validations/finance";

type AnalyticsDashboardProps = {
  reports: CurrencyAnalyticsReport[];
  accounts: FinanceAccountRow[];
  bounds: AnalyticsWindowBounds;
  localCurrentMonthIso: string;
  trendsError?: string;
  categoriesError?: string;
  accountsError?: string;
};

export function AnalyticsDashboard({
  reports,
  accounts,
  bounds,
  localCurrentMonthIso,
  trendsError,
  categoriesError,
  accountsError,
}: AnalyticsDashboardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [exportOpen, setExportOpen] = useState(false);

  const firstMonthIso = bounds.chartMonths[0] ?? bounds.anchorMonth;
  const windowLabel = `${formatMonthLabel(firstMonthIso)} – ${formatMonthLabel(bounds.anchorMonth)}`;
  const isAnchorCurrentMonth = bounds.anchorMonth === localCurrentMonthIso;
  const isAnchorFutureMonth = bounds.anchorMonth > localCurrentMonthIso;

  function navigateTo(nextRange: AnalyticsRangeKey, nextMonth: string) {
    const params = new URLSearchParams();
    params.set("range", nextRange);
    params.set("month", nextMonth);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    });
  }

  return (
    <div className="fin-stack">
      <header className="fin-page-header">
        <div>
          <p className="fin-eyebrow">Personal Finance</p>
          <h1 className="fin-page-title">Analytics &amp; Reports</h1>
          <p className="fin-page-subtitle">
            Multi-month cash flow trends, savings rate, category insights, and
            exact CSV exports across separate currencies.
          </p>

          <nav aria-label="Finance views" className="fin-subnav mt-3">
            <Link href="/finance" className="fin-subnav-link">
              Overview
            </Link>
            <Link href="/finance/recurring" className="fin-subnav-link">
              Recurring
            </Link>
            <Link
              href="/finance/analytics"
              aria-current="page"
              className="fin-subnav-link fin-subnav-link-active"
            >
              Analytics
            </Link>
          </nav>
        </div>

        <div className="fin-header-actions">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="fin-btn fin-btn-primary"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.614L6.295 8.235a.75.75 0 1 0-1.09 1.03l4.25 4.5a.75.75 0 0 0 1.09 0l4.25-4.5a.75.75 0 0 0-1.09-1.03l-2.955 3.129V2.75Z" />
              <path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z" />
            </svg>
            Export CSV
          </button>
        </div>
      </header>

      <section
        aria-label="Analytics period controls"
        className="fin-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] font-semibold text-[#F5F7FA]">
              {windowLabel}
            </p>
            {isAnchorCurrentMonth ? (
              <span className="fin-badge fin-badge-archived">
                Includes Month-to-date
              </span>
            ) : null}
            {isAnchorFutureMonth ? (
              <span className="fin-badge fin-badge-archived">
                Future anchor month
              </span>
            ) : null}
            {isPending ? (
              <span className="text-[12px] text-[#A7B0BC]">Updating…</span>
            ) : null}
          </div>
          <p className="text-[12px] text-[#A7B0BC]">
            Includes historical transactions from active and archived accounts.
            Currencies are never combined.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Reporting window length"
            className="fin-tabs"
          >
            <button
              type="button"
              onClick={() => navigateTo("6m", bounds.anchorMonth)}
              aria-pressed={bounds.range === "6m"}
              disabled={isPending}
              className={`fin-tab ${bounds.range === "6m" ? "fin-tab-active" : ""}`}
            >
              6 Months
            </button>
            <button
              type="button"
              onClick={() => navigateTo("12m", bounds.anchorMonth)}
              aria-pressed={bounds.range === "12m"}
              disabled={isPending}
              className={`fin-tab ${bounds.range === "12m" ? "fin-tab-active" : ""}`}
            >
              12 Months
            </button>
          </div>

          <div className="fin-month-switcher">
            <button
              type="button"
              onClick={() =>
                navigateTo(bounds.range, shiftMonthIso(bounds.anchorMonth, -1))
              }
              disabled={isPending}
              aria-label="Previous anchor month"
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
              aria-label="Select anchor month"
              value={bounds.anchorMonth}
              disabled={isPending}
              onChange={(event) => {
                if (/^\d{4}-\d{2}$/.test(event.target.value)) {
                  navigateTo(bounds.range, event.target.value);
                }
              }}
              className="fin-month-inline-input"
            />

            <button
              type="button"
              onClick={() =>
                navigateTo(bounds.range, shiftMonthIso(bounds.anchorMonth, 1))
              }
              disabled={isPending}
              aria-label="Next anchor month"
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
      </section>

      {trendsError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          {trendsError}
        </div>
      ) : null}

      {categoriesError && reports.length === 0 ? (
        <div role="alert" className="fin-alert fin-alert-warning">
          {categoriesError}
        </div>
      ) : null}

      {accountsError ? (
        <div role="status" className="fin-alert fin-alert-warning">
          {accountsError}
        </div>
      ) : null}

      {!trendsError && !categoriesError && reports.length === 0 ? (
        <section className="fin-empty space-y-3">
          <p className="text-[16px] font-semibold text-[#F5F7FA]">
            No financial activity in this {bounds.chartMonthsCount}-month window
          </p>
          <p className="mx-auto max-w-md text-[14px] text-[#A7B0BC]">
            Record income or expense transactions in Finance Overview, or switch
            to a different month to inspect historical trends.
          </p>
          <div className="pt-1">
            <Link href="/finance" className="fin-btn fin-btn-secondary">
              Go to Finance Overview
            </Link>
          </div>
        </section>
      ) : null}

      {reports.map((report) => (
        <section
          key={report.currency}
          aria-label={`${report.currency} financial analytics`}
          className="fin-card space-y-6 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2F38] pb-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="fin-badge fin-badge-currency text-[13px]">
                {report.currency}
              </span>
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#F5F7FA]">
                {report.currency} Performance
              </h2>
            </div>

            {!trendsError ? (
              <span className="text-[13px] tabular-nums text-[#A7B0BC]">
                {report.totalTransactionCount}{" "}
                {report.totalTransactionCount === "1"
                  ? "transaction"
                  : "transactions"}{" "}
                in {bounds.chartMonthsCount} months
              </span>
            ) : (
              <span className="text-[12px] text-[#F59E0B]">
                Trend totals unavailable
              </span>
            )}
          </div>

          {!trendsError ? (
            <IncomeExpenseTrendChart
              key={`${report.currency}-${bounds.range}-${bounds.anchorMonth}`}
              currency={report.currency}
              points={report.trendPoints}
              rangeMonths={bounds.chartMonthsCount}
            />
          ) : null}

          <SpendingInsights
            report={report}
            rangeMonths={bounds.chartMonthsCount}
            trendsUnavailable={Boolean(trendsError)}
            categoryError={categoriesError}
          />
        </section>
      ))}

      {exportOpen ? (
        <CsvExportDialog
          key={`${bounds.chartStartIso}-${bounds.inclusiveEndIso}`}
          accounts={accounts}
          defaultStartIso={bounds.chartStartIso}
          defaultEndIso={bounds.inclusiveEndIso}
          onClose={() => setExportOpen(false)}
        />
      ) : null}
    </div>
  );
}
