"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AccountsWorkspace } from "@/components/finance/accounts-workspace";
import { BudgetsWorkspace } from "@/components/finance/budgets-workspace";
import { TransactionsWorkspace } from "@/components/finance/transactions-workspace";
import type { SupportedCurrency } from "@/lib/finance/currency";
import type {
  AccountSummaryData,
  MonthlyCategoryTotalData,
  MonthlyCurrencyTotalData,
} from "@/lib/finance/reporting";
import type {
  FinanceAccountRow,
  FinanceBudgetRow,
  FinanceLedgerFilters,
  FinanceTransactionRow,
} from "@/lib/validations/finance";

type FinanceDashboardProps = {
  accounts: FinanceAccountRow[];
  accountSummaries: Record<string, AccountSummaryData | null>;
  defaultCurrency: SupportedCurrency;
  accountsLoadError?: string;
  budgets: FinanceBudgetRow[];
  budgetsLoadError?: string;
  transactions: FinanceTransactionRow[];
  totalFilteredCount: number;
  filters: FinanceLedgerFilters;
  defaultDateIso: string;
  currencyTotals: MonthlyCurrencyTotalData[];
  categoryTotals: MonthlyCategoryTotalData[];
  currencySummaryError?: string;
  categorySummaryError?: string;
  ledgerError?: string;
  pendingRecurringCount?: number;
  recurringSyncWarning?: string;
};

export function FinanceDashboard({
  accounts,
  accountSummaries,
  defaultCurrency,
  accountsLoadError,
  budgets,
  budgetsLoadError,
  transactions,
  totalFilteredCount,
  filters,
  defaultDateIso,
  currencyTotals,
  categoryTotals,
  currencySummaryError,
  categorySummaryError,
  ledgerError,
  pendingRecurringCount = 0,
  recurringSyncWarning,
}: FinanceDashboardProps) {
  const [createAccountSignal, setCreateAccountSignal] = useState(0);
  const [createTransactionSignal, setCreateTransactionSignal] = useState(0);

  const hasActiveAccounts = useMemo(
    () => accounts.some((account) => account.archived_at === null),
    [accounts]
  );

  return (
    <div className="fin-stack">
      <header className="fin-page-header">
        <div>
          <p className="fin-eyebrow">Personal Finance</p>
          <h1 className="fin-page-title">Finance</h1>
          <p className="fin-page-subtitle">
            Monitor account balances, monthly cash flow, and transactions across
            currencies.
          </p>

          <nav aria-label="Finance views" className="fin-subnav mt-3">
            <Link
              href="/finance"
              aria-current="page"
              className="fin-subnav-link fin-subnav-link-active"
            >
              Overview
            </Link>
            <Link href="/finance/recurring" className="fin-subnav-link">
              Recurring
            </Link>
            <Link href="/finance/analytics" className="fin-subnav-link">
              Analytics
            </Link>
          </nav>
        </div>

        <div className="fin-header-actions">
          <button
            type="button"
            onClick={() => setCreateAccountSignal((prev) => prev + 1)}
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
            New Account
          </button>

          <button
            type="button"
            onClick={() => setCreateTransactionSignal((prev) => prev + 1)}
            disabled={!hasActiveAccounts}
            title={
              hasActiveAccounts
                ? "Record a new income or expense"
                : "Create or restore an active account before recording transactions"
            }
            className="fin-btn fin-btn-primary"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
            </svg>
            Record Transaction
          </button>
        </div>
      </header>

      {pendingRecurringCount > 0 ? (
        <div
          role="status"
          className="fin-alert fin-alert-warning flex-wrap"
        >
          <div className="space-y-0.5">
            <p className="font-semibold text-[#FDE68A]">
              {pendingRecurringCount} pending recurring{" "}
              {pendingRecurringCount === 1 ? "confirmation" : "confirmations"}
            </p>
            <p className="text-[13px] text-[#FDE68A]/85">
              Review due recurring transactions to confirm them into your ledger
              or skip them.
            </p>
          </div>
          <Link
            href="/finance/recurring"
            className="fin-btn fin-btn-secondary fin-btn-sm shrink-0"
          >
            Review pending →
          </Link>
        </div>
      ) : recurringSyncWarning ? (
        <div
          role="alert"
          className="fin-alert fin-alert-warning flex-wrap"
        >
          <span>{recurringSyncWarning}</span>
          <Link
            href="/finance/recurring"
            className="fin-btn fin-btn-secondary fin-btn-sm shrink-0"
          >
            Open Recurring
          </Link>
        </div>
      ) : null}

      <AccountsWorkspace
        accounts={accounts}
        accountSummaries={accountSummaries}
        defaultCurrency={defaultCurrency}
        loadError={accountsLoadError}
        hideHeader
        createTrigger={createAccountSignal}
      />

      <BudgetsWorkspace
        budgets={budgets}
        categoryTotals={categoryTotals}
        monthIso={filters.month}
        defaultCurrency={defaultCurrency}
        loadError={budgetsLoadError}
        spendingError={categorySummaryError}
      />

      <TransactionsWorkspace
        accounts={accounts}
        transactions={transactions}
        totalFilteredCount={totalFilteredCount}
        filters={filters}
        defaultDateIso={defaultDateIso}
        currencyTotals={currencyTotals}
        categoryTotals={categoryTotals}
        currencySummaryError={currencySummaryError}
        categorySummaryError={categorySummaryError}
        ledgerError={ledgerError}
        hideHeader
        createTrigger={createTransactionSignal}
      />
    </div>
  );
}
