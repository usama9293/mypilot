import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FinanceDashboard } from "@/components/finance/finance-dashboard";
import { AppHeader } from "@/components/layout/app-header";
import {
  DEFAULT_FINANCE_CURRENCY,
  isSupportedCurrency,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  type AccountSummaryData,
  buildUnavailableAccountSummaries,
  getLocalFinanceDateContext,
  getMonthDateRange,
  type MonthlyCategoryTotalData,
  type MonthlyCurrencyTotalData,
  normalizeAccountSummaries,
  normalizeMonthlyCategoryTotals,
  normalizeMonthlyCurrencyTotals,
  resolveOutOfBoundsPageRecovery,
} from "@/lib/finance/reporting";
import {
  FINANCE_TRANSACTIONS_PAGE_SIZE,
  type FinanceAccountRow,
  type FinanceBudgetRow,
  type FinanceLedgerFilters,
  type FinanceTransactionRow,
  parseFinanceLedgerQueryParams,
} from "@/lib/validations/finance";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Finance — MyPilot",
  description:
    "Track accounts, transactions, and monthly cash flow in MyPilot.",
};

type FinancePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function fetchPaginatedTransactions(
  supabase: ReturnType<typeof createClient>,
  filters: FinanceLedgerFilters,
  monthStartIso: string,
  monthEndIso: string,
  page: number
) {
  const offset = (page - 1) * FINANCE_TRANSACTIONS_PAGE_SIZE;
  let query = supabase
    .from("finance_transactions")
    .select("*", { count: "exact" })
    .gte("transaction_date", monthStartIso)
    .lt("transaction_date", monthEndIso);

  if (filters.accountId) {
    query = query.eq("account_id", filters.accountId);
  }
  if (filters.type) {
    query = query.eq("type", filters.type);
  }
  if (filters.category) {
    query = query.eq("category", filters.category);
  }

  return query
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + FINANCE_TRANSACTIONS_PAGE_SIZE - 1);
}

async function FinanceContent({ searchParams }: FinancePageProps) {
  await io();
  const [cookieStore, resolvedSearchParams] = await Promise.all([
    cookies(),
    searchParams,
  ]);
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/finance");
  }

  const [{ data: profile }, { error: recurringSyncError }] = await Promise.all([
    supabase
      .from("profiles")
      .select("default_currency, timezone")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.rpc("sync_due_finance_recurring_occurrences"),
  ]);

  const recurringSyncWarning = recurringSyncError
    ? "Unable to check for newly due recurring transactions right now. Visit Recurring to review your schedules."
    : undefined;

  const rawDefaultCurrency = profile?.default_currency?.trim().toUpperCase();
  const defaultCurrency: SupportedCurrency =
    rawDefaultCurrency && isSupportedCurrency(rawDefaultCurrency)
      ? rawDefaultCurrency
      : DEFAULT_FINANCE_CURRENCY;

  const dateContext = getLocalFinanceDateContext(profile?.timezone);
  const filters = parseFinanceLedgerQueryParams(
    resolvedSearchParams,
    dateContext.currentMonthIso
  );
  const { monthStartIso, monthEndIso } = getMonthDateRange(filters.month);

  const [
    { data: accountsData, error: accountsError },
    { data: summaryRows, error: summariesError },
    { data: monthlyCurrencyRows, error: monthlyCurrencyError },
    { data: monthlyCategoryRows, error: monthlyCategoryError },
    { data: budgetsData, error: budgetsError },
    initialLedgerResult,
    { count: pendingRecurringCountRaw, error: pendingRecurringCountError },
  ] = await Promise.all([
    supabase
      .from("finance_accounts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase.rpc("get_finance_account_summaries"),
    supabase.rpc("get_finance_monthly_currency_totals", {
      p_month_start: monthStartIso,
      p_month_end: monthEndIso,
    }),
    supabase.rpc("get_finance_monthly_category_totals", {
      p_month_start: monthStartIso,
      p_month_end: monthEndIso,
    }),
    supabase
      .from("finance_budgets")
      .select("*")
      .eq("budget_month", monthStartIso)
      .order("currency", { ascending: true })
      .order("category", { ascending: true }),
    fetchPaginatedTransactions(
      supabase,
      filters,
      monthStartIso,
      monthEndIso,
      filters.page
    ),
    supabase
      .from("finance_recurring_occurrences")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
  ]);

  const pendingRecurringCount =
    !pendingRecurringCountError && typeof pendingRecurringCountRaw === "number"
      ? pendingRecurringCountRaw
      : 0;

  const accounts: FinanceAccountRow[] = accountsData ?? [];
  let accountSummaries: Record<string, AccountSummaryData | null> = {};
  let accountsLoadError: string | undefined;

  if (accountsError) {
    accountsLoadError =
      "Unable to load your finance accounts right now. Please refresh and try again.";
  } else if (summariesError) {
    accountSummaries = buildUnavailableAccountSummaries(accounts);
    accountsLoadError =
      "Unable to verify account balances and transaction counts right now. Account deletion and opening-balance editing are temporarily disabled.";
  } else {
    const normalized = normalizeAccountSummaries(accounts, summaryRows ?? []);
    accountSummaries = normalized.summaryByAccount;
    if (normalized.hasUnavailableSummary) {
      accountsLoadError =
        "Account balances or transaction counts could not be verified for one or more accounts. Account deletion and opening-balance editing are disabled for those accounts.";
    }
  }

  let currencyTotals: MonthlyCurrencyTotalData[] = [];
  let currencySummaryError: string | undefined;

  if (monthlyCurrencyError) {
    currencySummaryError =
      "Unable to load monthly totals right now. Please refresh and try again.";
  } else {
    const normalizedCurrency = normalizeMonthlyCurrencyTotals(
      monthlyCurrencyRows ?? []
    );
    if (normalizedCurrency.hasMalformedRow) {
      currencySummaryError =
        "Unable to verify monthly totals right now. Please refresh and try again.";
      currencyTotals = [];
    } else {
      currencyTotals = normalizedCurrency.totals;
    }
  }

  let categoryTotals: MonthlyCategoryTotalData[] = [];
  let categorySummaryError: string | undefined;

  if (monthlyCategoryError) {
    categorySummaryError =
      "Unable to load category expense breakdown right now.";
  } else {
    const normalizedCategories = normalizeMonthlyCategoryTotals(
      monthlyCategoryRows ?? []
    );
    if (normalizedCategories.hasMalformedRow) {
      categorySummaryError =
        "Unable to verify category expense breakdown right now.";
      categoryTotals = [];
    } else {
      categoryTotals = normalizedCategories.totals;
    }
  }

  const budgets: FinanceBudgetRow[] = budgetsError ? [] : (budgetsData ?? []);
  const budgetsLoadError = budgetsError
    ? "Unable to load your monthly budgets right now. Please refresh and try again."
    : undefined;

  let transactions: FinanceTransactionRow[] = initialLedgerResult.data ?? [];
  let totalFilteredCount = initialLedgerResult.count ?? 0;
  let ledgerError = initialLedgerResult.error
    ? "Unable to load transactions right now. Please refresh and try again."
    : undefined;
  let effectivePage = filters.page;

  // Recover gracefully if the requested page is out of bounds (including PostgREST
  // HTTP 416 / PGRST103 after deleting the final row on page N or visiting a high page).
  const pageRecovery = resolveOutOfBoundsPageRecovery({
    requestedPage: filters.page,
    pageSize: FINANCE_TRANSACTIONS_PAGE_SIZE,
    errorCode: initialLedgerResult.error?.code,
    exactCount: initialLedgerResult.count,
  });

  if (pageRecovery.shouldRecover) {
    effectivePage = pageRecovery.targetPage;
    const recoveredResult = await fetchPaginatedTransactions(
      supabase,
      filters,
      monthStartIso,
      monthEndIso,
      effectivePage
    );

    if (recoveredResult.error) {
      ledgerError =
        "Unable to load transactions right now. Please refresh and try again.";
      transactions = [];
    } else {
      ledgerError = undefined;
      transactions = recoveredResult.data ?? [];
      totalFilteredCount = recoveredResult.count ?? totalFilteredCount;
    }
  }

  const effectiveFilters: FinanceLedgerFilters = {
    ...filters,
    page: effectivePage,
  };

  return (
    <div className="fin-shell font-sans">
      <AppHeader activePage="finance" userEmail={user.email} variant="finance" />

      <main className="fin-main">
        <FinanceDashboard
          accounts={accounts}
          accountSummaries={accountSummaries}
          defaultCurrency={defaultCurrency}
          accountsLoadError={accountsLoadError}
          budgets={budgets}
          budgetsLoadError={budgetsLoadError}
          transactions={transactions}
          totalFilteredCount={totalFilteredCount}
          filters={effectiveFilters}
          defaultDateIso={dateContext.todayIso}
          currencyTotals={currencyTotals}
          categoryTotals={categoryTotals}
          currencySummaryError={currencySummaryError}
          categorySummaryError={categorySummaryError}
          ledgerError={ledgerError}
          pendingRecurringCount={pendingRecurringCount}
          recurringSyncWarning={recurringSyncWarning}
        />
      </main>
    </div>
  );
}

function FinanceFallback() {
  return (
    <div className="fin-shell items-center justify-center px-6 font-sans">
      <div className="flex items-center gap-2.5 text-sm text-[#A7B0BC]">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
        Loading your finance workspace…
      </div>
    </div>
  );
}

export default function FinancePage({ searchParams }: FinancePageProps) {
  return (
    <Suspense fallback={<FinanceFallback />}>
      <FinanceContent searchParams={searchParams} />
    </Suspense>
  );
}
