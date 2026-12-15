import {
  isSupportedCurrency,
  normalizeSupportedCurrency,
  type SupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";
import {
  formatMonthLabel,
  type MonthlyCategoryTotalData,
  parseNonNegativeIntegerString,
  parseSignedIntegerString,
  shiftMonthIso,
} from "@/lib/finance/reporting";
import { isValidYearMonth } from "@/lib/validations/finance";

export const ANALYTICS_RANGES = ["6m", "12m"] as const;
export type AnalyticsRangeKey = (typeof ANALYTICS_RANGES)[number];

export type AnalyticsQueryParams = {
  range: AnalyticsRangeKey;
  anchorMonth: string;
};

export type AnalyticsWindowBounds = {
  range: AnalyticsRangeKey;
  anchorMonth: string;
  chartMonthsCount: 6 | 12;
  chartMonths: string[];
  comparisonPrevMonth: string;
  chartStartIso: string;
  /** First-of-month date including one extra preceding month (7m for 6m, 13m for 12m). */
  trendFetchStartIso: string;
  /** Exclusive first-of-month upper bound (half-open [start, end)). */
  rangeEndIso: string;
  /** Inclusive calendar end date for the anchor month (for CSV export defaults). */
  inclusiveEndIso: string;
};

export type RpcMonthlyTrendRow = {
  bucket_month: unknown;
  currency: unknown;
  total_income_minor: unknown;
  total_expense_minor: unknown;
  net_minor: unknown;
  transaction_count: unknown;
};

export type NormalizedMonthlyTrendRow = {
  monthIso: string;
  currency: SupportedCurrency;
  totalIncomeMinor: string;
  totalExpenseMinor: string;
  netMinor: string;
  transactionCount: string;
};

export type MonthlyTrendPoint = {
  monthIso: string;
  shortLabel: string;
  fullLabel: string;
  incomeMinor: string;
  expenseMinor: string;
  netMinor: string;
  transactionCount: string;
  incomeBarPercent: number;
  expenseBarPercent: number;
  isPartialMonth: boolean;
  isFutureMonth: boolean;
};

export type MoMComparisonData = {
  status: "compared" | "new_spending" | "no_activity";
  currentMonthIso: string;
  previousMonthIso: string;
  currentExpenseMinor: string;
  previousExpenseMinor: string;
  deltaMinor: string;
  deltaPercentLabel: string;
  isCurrentPartial: boolean;
};

export type AverageSpendingData = {
  averageCompletedMonthlyMinor: string | null;
  completedMonthsCount: number;
  hasPartialCurrentMonth: boolean;
  currentMonthToDateMinor: string | null;
  currentMonthIso: string;
};

export type CategoryBreakdownItem = {
  category: string;
  totalExpenseMinor: string;
  transactionCount: string;
  sharePercentLabel: string;
  barWidthPercent: number;
};

export type CurrencyAnalyticsReport = {
  currency: SupportedCurrency;
  trendPoints: MonthlyTrendPoint[];
  totalIncomeMinor: string;
  totalExpenseMinor: string;
  netCashFlowMinor: string;
  totalTransactionCount: string;
  savingsRateLabel: string | null;
  momComparison: MoMComparisonData;
  averageSpending: AverageSpendingData;
  topCategories: CategoryBreakdownItem[];
  categoryBreakdown: CategoryBreakdownItem[];
};

function getFirstParam(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parseAnalyticsQueryParams(
  searchParams: Record<string, string | string[] | undefined>,
  defaultMonthIso: string
): AnalyticsQueryParams {
  const rawRange = getFirstParam(searchParams.range)?.trim();
  const range: AnalyticsRangeKey = rawRange === "12m" ? "12m" : "6m";

  const rawMonth = getFirstParam(searchParams.month)?.trim();
  const anchorMonth =
    rawMonth && isValidYearMonth(rawMonth) ? rawMonth : defaultMonthIso;

  return { range, anchorMonth };
}

export function getLastDayOfMonthIso(monthIso: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (!match) {
    throw new Error(`Invalid YYYY-MM month string: "${monthIso}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDate = new Date(Date.UTC(year, month, 0));
  const day = lastDate.getUTCDate();
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function formatShortMonthLabel(monthIso: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (!match) return monthIso;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export function getAnalyticsWindowBounds(
  anchorMonthIso: string,
  range: AnalyticsRangeKey
): AnalyticsWindowBounds {
  const chartMonthsCount: 6 | 12 = range === "12m" ? 12 : 6;
  const chartMonths: string[] = [];

  for (let offset = -(chartMonthsCount - 1); offset <= 0; offset += 1) {
    chartMonths.push(shiftMonthIso(anchorMonthIso, offset));
  }

  const firstChartMonth = chartMonths[0];
  const extraComparisonMonth = shiftMonthIso(firstChartMonth, -1);
  const nextAfterAnchor = shiftMonthIso(anchorMonthIso, 1);

  return {
    range,
    anchorMonth: anchorMonthIso,
    chartMonthsCount,
    chartMonths,
    comparisonPrevMonth: shiftMonthIso(anchorMonthIso, -1),
    chartStartIso: `${firstChartMonth}-01`,
    trendFetchStartIso: `${extraComparisonMonth}-01`,
    rangeEndIso: `${nextAfterAnchor}-01`,
    inclusiveEndIso: getLastDayOfMonthIso(anchorMonthIso),
  };
}

/**
 * Exact half-away-from-zero nearest-integer BigInt division (zero floats).
 * Mathematically exact for both even and odd denominators.
 */
export function divideBigIntRoundNearest(
  numerator: bigint,
  denominator: bigint
): bigint {
  if (denominator === BigInt(0)) {
    throw new Error("Division by zero in BigInt arithmetic.");
  }

  const isNegative =
    (numerator < BigInt(0)) !== (denominator < BigInt(0));
  const absNum = numerator < BigInt(0) ? -numerator : numerator;
  const absDen = denominator < BigInt(0) ? -denominator : denominator;

  const roundedAbs =
    (absNum * BigInt(2) + absDen) / (absDen * BigInt(2));
  return isNegative && roundedAbs > BigInt(0) ? -roundedAbs : roundedAbs;
}

export function formatTenthsPercent(
  tenths: bigint,
  options?: { showPlus?: boolean }
): string {
  const isNegative = tenths < BigInt(0);
  const abs = isNegative ? -tenths : tenths;
  const whole = abs / BigInt(10);
  const frac = abs % BigInt(10);

  const sign = isNegative
    ? "-"
    : options?.showPlus && abs > BigInt(0)
      ? "+"
      : "";

  return `${sign}${whole.toString()}.${frac.toString()}%`;
}

export function computeSavingsRateLabel(
  totalIncome: bigint,
  totalExpense: bigint
): string | null {
  if (totalIncome <= BigInt(0)) {
    return null;
  }

  const net = totalIncome - totalExpense;
  const tenths = divideBigIntRoundNearest(net * BigInt(1000), totalIncome);
  return formatTenthsPercent(tenths);
}

export function computeMoMComparison(input: {
  currentExpense: bigint;
  previousExpense: bigint;
  currentMonthIso: string;
  previousMonthIso: string;
  isCurrentPartial: boolean;
}): MoMComparisonData {
  const {
    currentExpense,
    previousExpense,
    currentMonthIso,
    previousMonthIso,
    isCurrentPartial,
  } = input;

  if (previousExpense > BigInt(0)) {
    const delta = currentExpense - previousExpense;
    const tenths = divideBigIntRoundNearest(
      delta * BigInt(1000),
      previousExpense
    );
    return {
      status: "compared",
      currentMonthIso,
      previousMonthIso,
      currentExpenseMinor: currentExpense.toString(),
      previousExpenseMinor: previousExpense.toString(),
      deltaMinor: delta.toString(),
      deltaPercentLabel: formatTenthsPercent(tenths, { showPlus: true }),
      isCurrentPartial,
    };
  }

  if (currentExpense > BigInt(0)) {
    return {
      status: "new_spending",
      currentMonthIso,
      previousMonthIso,
      currentExpenseMinor: currentExpense.toString(),
      previousExpenseMinor: "0",
      deltaMinor: currentExpense.toString(),
      deltaPercentLabel: "New spending",
      isCurrentPartial,
    };
  }

  return {
    status: "no_activity",
    currentMonthIso,
    previousMonthIso,
    currentExpenseMinor: "0",
    previousExpenseMinor: "0",
    deltaMinor: "0",
    deltaPercentLabel: "0.0%",
    isCurrentPartial,
  };
}

export function normalizeMonthlyTrendRows(
  rpcRows: ReadonlyArray<RpcMonthlyTrendRow>
): {
  rows: NormalizedMonthlyTrendRow[];
  hasMalformedRow: boolean;
} {
  const rows: NormalizedMonthlyTrendRow[] = [];
  let hasMalformedRow = false;

  for (const row of rpcRows) {
    if (
      typeof row.bucket_month !== "string" ||
      !/^\d{4}-\d{2}-01$/.test(row.bucket_month.trim())
    ) {
      hasMalformedRow = true;
      continue;
    }

    const monthIso = row.bucket_month.trim().slice(0, 7);
    if (!isValidYearMonth(monthIso)) {
      hasMalformedRow = true;
      continue;
    }

    if (typeof row.currency !== "string" || !isSupportedCurrency(row.currency)) {
      hasMalformedRow = true;
      continue;
    }

    const currency = normalizeSupportedCurrency(row.currency);
    const totalIncomeMinor = parseNonNegativeIntegerString(
      row.total_income_minor
    );
    const totalExpenseMinor = parseNonNegativeIntegerString(
      row.total_expense_minor
    );
    const netMinor = parseSignedIntegerString(row.net_minor);
    const transactionCount = parseNonNegativeIntegerString(
      row.transaction_count
    );

    if (
      totalIncomeMinor === null ||
      totalExpenseMinor === null ||
      netMinor === null ||
      transactionCount === null
    ) {
      hasMalformedRow = true;
      continue;
    }

    rows.push({
      monthIso,
      currency,
      totalIncomeMinor,
      totalExpenseMinor,
      netMinor,
      transactionCount,
    });
  }

  return { rows, hasMalformedRow };
}

function computeBarPercent(value: bigint, maxVal: bigint): number {
  if (maxVal <= BigInt(0) || value <= BigInt(0)) return 0;
  const pct = divideBigIntRoundNearest(value * BigInt(100), maxVal);
  if (pct <= BigInt(0)) return 2; // Tiny visible sliver for non-zero values
  if (pct >= BigInt(100)) return 100;
  return Number(pct);
}

export function buildCurrencyAnalyticsReports(input: {
  trendRows: ReadonlyArray<NormalizedMonthlyTrendRow>;
  categoryRows: ReadonlyArray<MonthlyCategoryTotalData>;
  bounds: AnalyticsWindowBounds;
  localCurrentMonthIso: string;
  isTrendsUnavailable: boolean;
  isCategoriesUnavailable: boolean;
}): CurrencyAnalyticsReport[] {
  const {
    trendRows,
    categoryRows,
    bounds,
    localCurrentMonthIso,
    isTrendsUnavailable,
    isCategoriesUnavailable,
  } = input;

  const currenciesSet = new Set<SupportedCurrency>();
  const chartMonthsSet = new Set<string>(bounds.chartMonths);

  if (!isTrendsUnavailable) {
    for (const row of trendRows) {
      if (chartMonthsSet.has(row.monthIso)) {
        currenciesSet.add(row.currency);
      }
    }
  }
  if (!isCategoriesUnavailable) {
    for (const row of categoryRows) {
      if (isSupportedCurrency(row.currency)) {
        currenciesSet.add(normalizeSupportedCurrency(row.currency));
      }
    }
  }

  const sortedCurrencies = Array.from(currenciesSet).sort();
  const reports: CurrencyAnalyticsReport[] = [];

  for (const currency of sortedCurrencies) {
    const byMonth = new Map<string, NormalizedMonthlyTrendRow>();
    if (!isTrendsUnavailable) {
      for (const row of trendRows) {
        if (row.currency === currency) {
          byMonth.set(row.monthIso, row);
        }
      }
    }

    // First pass over the 6m or 12m chart window (extra comparison month excluded from chart!)
    let maxMonthlyVal = BigInt(0);
    let totalIncome = BigInt(0);
    let totalExpense = BigInt(0);
    let totalTxCount = BigInt(0);
    let completedMonthsExpense = BigInt(0);
    let completedMonthsCount = 0;

    const rawPoints = bounds.chartMonths.map((monthIso) => {
      const row = byMonth.get(monthIso);
      const income = row ? toExactBigInt(row.totalIncomeMinor) : BigInt(0);
      const expense = row ? toExactBigInt(row.totalExpenseMinor) : BigInt(0);
      const net = row ? toExactBigInt(row.netMinor) : BigInt(0);
      const txCount = row ? toExactBigInt(row.transactionCount) : BigInt(0);

      if (income > maxMonthlyVal) maxMonthlyVal = income;
      if (expense > maxMonthlyVal) maxMonthlyVal = expense;

      totalIncome += income;
      totalExpense += expense;
      totalTxCount += txCount;

      const isPartialMonth = monthIso === localCurrentMonthIso;
      const isFutureMonth = monthIso > localCurrentMonthIso;

      if (!isPartialMonth && !isFutureMonth) {
        completedMonthsExpense += expense;
        completedMonthsCount += 1;
      }

      return {
        monthIso,
        income,
        expense,
        net,
        txCount,
        isPartialMonth,
        isFutureMonth,
      };
    });

    const trendPoints: MonthlyTrendPoint[] = rawPoints.map((pt) => ({
      monthIso: pt.monthIso,
      shortLabel: formatShortMonthLabel(pt.monthIso),
      fullLabel: formatMonthLabel(pt.monthIso),
      incomeMinor: pt.income.toString(),
      expenseMinor: pt.expense.toString(),
      netMinor: pt.net.toString(),
      transactionCount: pt.txCount.toString(),
      incomeBarPercent: computeBarPercent(pt.income, maxMonthlyVal),
      expenseBarPercent: computeBarPercent(pt.expense, maxMonthlyVal),
      isPartialMonth: pt.isPartialMonth,
      isFutureMonth: pt.isFutureMonth,
    }));

    // Month-over-Month comparison: anchor month vs its preceding month
    const anchorRow = byMonth.get(bounds.anchorMonth);
    const prevRow = byMonth.get(bounds.comparisonPrevMonth);
    const anchorExpense = anchorRow
      ? toExactBigInt(anchorRow.totalExpenseMinor)
      : BigInt(0);
    const prevExpense = prevRow
      ? toExactBigInt(prevRow.totalExpenseMinor)
      : BigInt(0);

    const isAnchorPartial = bounds.anchorMonth === localCurrentMonthIso;
    const momComparison = computeMoMComparison({
      currentExpense: anchorExpense,
      previousExpense: prevExpense,
      currentMonthIso: bounds.anchorMonth,
      previousMonthIso: bounds.comparisonPrevMonth,
      isCurrentPartial: isAnchorPartial,
    });

    const hasPartialCurrentMonth = rawPoints.some((pt) => pt.isPartialMonth);
    const currentPartialPoint = rawPoints.find((pt) => pt.isPartialMonth);
    const averageCompletedMonthlyMinor =
      completedMonthsCount > 0
        ? divideBigIntRoundNearest(
            completedMonthsExpense,
            BigInt(completedMonthsCount)
          ).toString()
        : null;

    const averageSpending: AverageSpendingData = {
      averageCompletedMonthlyMinor,
      completedMonthsCount,
      hasPartialCurrentMonth,
      currentMonthToDateMinor: currentPartialPoint
        ? currentPartialPoint.expense.toString()
        : null,
      currentMonthIso: localCurrentMonthIso,
    };

    // Expense category breakdown & top 3 highest spending categories
    const currencyCategoryRows = isCategoriesUnavailable
      ? []
      : categoryRows.filter(
          (row) =>
            isSupportedCurrency(row.currency) &&
            normalizeSupportedCurrency(row.currency) === currency
        );

    let totalCategoryExpense = BigInt(0);
    for (const cat of currencyCategoryRows) {
      totalCategoryExpense += toExactBigInt(cat.totalExpenseMinor);
    }

    const categoryBreakdown: CategoryBreakdownItem[] = currencyCategoryRows.map(
      (cat) => {
        const exp = toExactBigInt(cat.totalExpenseMinor);
        const tenths =
          totalCategoryExpense > BigInt(0)
            ? divideBigIntRoundNearest(exp * BigInt(1000), totalCategoryExpense)
            : BigInt(0);
        const barPct = computeBarPercent(exp, totalCategoryExpense);

        return {
          category: cat.category,
          totalExpenseMinor: exp.toString(),
          transactionCount: cat.transactionCount,
          sharePercentLabel: formatTenthsPercent(tenths),
          barWidthPercent: barPct,
        };
      }
    );

    const netCashFlow = totalIncome - totalExpense;
    const savingsRateLabel = computeSavingsRateLabel(totalIncome, totalExpense);

    reports.push({
      currency,
      trendPoints,
      totalIncomeMinor: totalIncome.toString(),
      totalExpenseMinor: totalExpense.toString(),
      netCashFlowMinor: netCashFlow.toString(),
      totalTransactionCount: totalTxCount.toString(),
      savingsRateLabel,
      momComparison,
      averageSpending,
      topCategories: categoryBreakdown.slice(0, 3),
      categoryBreakdown,
    });
  }

  return reports;
}
