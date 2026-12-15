import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AnalyticsDashboard } from "@/components/finance/analytics-dashboard";
import { AppHeader } from "@/components/layout/app-header";
import {
  buildCurrencyAnalyticsReports,
  getAnalyticsWindowBounds,
  type NormalizedMonthlyTrendRow,
  normalizeMonthlyTrendRows,
  parseAnalyticsQueryParams,
} from "@/lib/finance/analytics";
import {
  getLocalFinanceDateContext,
  type MonthlyCategoryTotalData,
  normalizeMonthlyCategoryTotals,
} from "@/lib/finance/reporting";
import type { FinanceAccountRow } from "@/lib/validations/finance";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Finance Analytics — MyPilot",
  description:
    "Analyze income vs expenses trends, savings rate, category spending, and export CSV reports in MyPilot.",
};

type FinanceAnalyticsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function FinanceAnalyticsContent({
  searchParams,
}: FinanceAnalyticsPageProps) {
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
    redirect("/login?next=/finance/analytics");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();

  const dateContext = getLocalFinanceDateContext(profile?.timezone);
  const queryParams = parseAnalyticsQueryParams(
    resolvedSearchParams,
    dateContext.currentMonthIso
  );
  const bounds = getAnalyticsWindowBounds(
    queryParams.anchorMonth,
    queryParams.range
  );

  const [
    { data: accountsData, error: accountsQueryError },
    { data: trendRpcRows, error: trendRpcError },
    { data: categoryRpcRows, error: categoryRpcError },
  ] = await Promise.all([
    supabase
      .from("finance_accounts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase.rpc("get_finance_monthly_trends", {
      p_range_start: bounds.trendFetchStartIso,
      p_range_end: bounds.rangeEndIso,
    }),
    supabase.rpc("get_finance_monthly_category_totals", {
      p_month_start: bounds.chartStartIso,
      p_month_end: bounds.rangeEndIso,
    }),
  ]);

  const accounts: FinanceAccountRow[] = accountsQueryError
    ? []
    : (accountsData ?? []);
  const accountsError = accountsQueryError
    ? "Account list could not be loaded for export filtering. You can still export across all accounts."
    : undefined;

  let trendRows: NormalizedMonthlyTrendRow[] = [];
  let trendsError: string | undefined;
  let isTrendsUnavailable = false;

  if (trendRpcError) {
    trendsError =
      "Unable to load monthly income and expense trends right now. Please refresh and try again.";
    isTrendsUnavailable = true;
  } else {
    const normalized = normalizeMonthlyTrendRows(trendRpcRows ?? []);
    if (normalized.hasMalformedRow) {
      trendsError =
        "Unable to verify monthly trend totals right now. Please refresh and try again.";
      isTrendsUnavailable = true;
    } else {
      trendRows = normalized.rows;
    }
  }

  let categoryRows: MonthlyCategoryTotalData[] = [];
  let categoriesError: string | undefined;
  let isCategoriesUnavailable = false;

  if (categoryRpcError) {
    categoriesError =
      "Unable to load expense category breakdown right now. Trend totals remain available above.";
    isCategoriesUnavailable = true;
  } else {
    const normalized = normalizeMonthlyCategoryTotals(categoryRpcRows ?? []);
    if (normalized.hasMalformedRow) {
      categoriesError =
        "Unable to verify expense category totals right now. Trend totals remain available above.";
      isCategoriesUnavailable = true;
    } else {
      categoryRows = normalized.totals;
    }
  }

  const reports = buildCurrencyAnalyticsReports({
    trendRows,
    categoryRows,
    bounds,
    localCurrentMonthIso: dateContext.currentMonthIso,
    isTrendsUnavailable,
    isCategoriesUnavailable,
  });

  return (
    <div className="fin-shell font-sans">
      <AppHeader activePage="finance" userEmail={user.email} variant="finance" />

      <main className="fin-main">
        <AnalyticsDashboard
          reports={reports}
          accounts={accounts}
          bounds={bounds}
          localCurrentMonthIso={dateContext.currentMonthIso}
          trendsError={trendsError}
          categoriesError={categoriesError}
          accountsError={accountsError}
        />
      </main>
    </div>
  );
}

function FinanceAnalyticsFallback() {
  return (
    <div className="fin-shell items-center justify-center px-6 font-sans">
      <div className="flex items-center gap-2.5 text-sm text-[#A7B0BC]">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
        Loading financial analytics…
      </div>
    </div>
  );
}

export default function FinanceAnalyticsPage({
  searchParams,
}: FinanceAnalyticsPageProps) {
  return (
    <Suspense fallback={<FinanceAnalyticsFallback />}>
      <FinanceAnalyticsContent searchParams={searchParams} />
    </Suspense>
  );
}
