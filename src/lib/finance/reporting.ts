import {
  isSupportedCurrency,
  normalizeSupportedCurrency,
  type SupportedCurrency,
  toExactBigInt,
} from "@/lib/finance/currency";
import {
  type ExpenseCategory,
  type FinanceAccountRow,
  type FinanceBudgetRow,
  isCategoryValidForType,
} from "@/lib/validations/finance";

export const DEFAULT_FINANCE_TIMEZONE = "Asia/Karachi";

export type LocalFinanceDateContext = {
  todayIso: string;
  currentMonthIso: string;
  timezone: string;
};

export function resolveSafeFinanceTimezone(
  timezone: string | null | undefined
): string {
  const candidate = timezone?.trim();
  if (!candidate) return DEFAULT_FINANCE_TIMEZONE;

  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: candidate }).format(
      new Date()
    );
    return candidate;
  } catch {
    return DEFAULT_FINANCE_TIMEZONE;
  }
}

export function getLocalFinanceDateContext(
  timezone: string | null | undefined,
  now: Date = new Date()
): LocalFinanceDateContext {
  const safeTz = resolveSafeFinanceTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";

  return {
    todayIso: `${year}-${month}-${day}`,
    currentMonthIso: `${year}-${month}`,
    timezone: safeTz,
  };
}

export function getMonthDateRange(monthIso: string): {
  monthStartIso: string;
  monthEndIso: string;
} {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (!match) {
    throw new Error(`Invalid YYYY-MM month string: "${monthIso}"`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month number in "${monthIso}"`);
  }

  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  return {
    monthStartIso: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`,
    monthEndIso: `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01`,
  };
}

export function shiftMonthIso(monthIso: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (!match) return monthIso;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const shifted = new Date(Date.UTC(year, monthIndex + deltaMonths, 1));
  const nextYear = shifted.getUTCFullYear();
  const nextMonth = shifted.getUTCMonth() + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}`;
}

export function formatMonthLabel(monthIso: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (!match) return monthIso;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export type AccountSummaryData = {
  accountId: string;
  currency: string;
  openingBalanceMinor: string;
  totalIncomeMinor: string;
  totalExpenseMinor: string;
  currentBalanceMinor: string;
  transactionCount: string;
};

export type RpcAccountSummaryRow = {
  account_id: string;
  currency: string;
  opening_balance_minor: string;
  total_income_minor: string;
  total_expense_minor: string;
  current_balance_minor: string;
  transaction_count: string;
};

export type MonthlyCurrencyTotalData = {
  currency: string;
  totalIncomeMinor: string;
  totalExpenseMinor: string;
  netMinor: string;
  transactionCount: string;
};

export type RpcMonthlyCurrencyRow = {
  currency: unknown;
  total_income_minor: unknown;
  total_expense_minor: unknown;
  net_minor: unknown;
  transaction_count: unknown;
};

export type MonthlyCategoryTotalData = {
  currency: string;
  category: string;
  totalExpenseMinor: string;
  transactionCount: string;
};

export type RpcMonthlyCategoryRow = {
  currency: unknown;
  category: unknown;
  total_expense_minor: unknown;
  transaction_count: unknown;
};

export function parseNonNegativeIntegerString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  // Normalize leading zeros while preserving exact integer string
  return BigInt(trimmed).toString();
}

export function parseSignedIntegerString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return BigInt(trimmed).toString();
}

export function normalizeAccountSummaries(
  accounts: ReadonlyArray<FinanceAccountRow>,
  rpcRows: ReadonlyArray<RpcAccountSummaryRow>
): {
  summaryByAccount: Record<string, AccountSummaryData | null>;
  hasUnavailableSummary: boolean;
} {
  const rpcById = new Map<string, RpcAccountSummaryRow>();
  for (const row of rpcRows) {
    rpcById.set(row.account_id, row);
  }

  const summaryByAccount: Record<string, AccountSummaryData | null> = {};
  let hasUnavailableSummary = false;

  for (const account of accounts) {
    const row = rpcById.get(account.id);
    if (!row) {
      summaryByAccount[account.id] = null;
      hasUnavailableSummary = true;
      continue;
    }

    const openingBalanceMinor = parseSignedIntegerString(
      row.opening_balance_minor
    );
    const totalIncomeMinor = parseNonNegativeIntegerString(
      row.total_income_minor
    );
    const totalExpenseMinor = parseNonNegativeIntegerString(
      row.total_expense_minor
    );
    const currentBalanceMinor = parseSignedIntegerString(
      row.current_balance_minor
    );
    const transactionCount = parseNonNegativeIntegerString(
      row.transaction_count
    );

    if (
      openingBalanceMinor === null ||
      totalIncomeMinor === null ||
      totalExpenseMinor === null ||
      currentBalanceMinor === null ||
      transactionCount === null
    ) {
      summaryByAccount[account.id] = null;
      hasUnavailableSummary = true;
      continue;
    }

    summaryByAccount[account.id] = {
      accountId: account.id,
      currency: row.currency,
      openingBalanceMinor,
      totalIncomeMinor,
      totalExpenseMinor,
      currentBalanceMinor,
      transactionCount,
    };
  }

  return { summaryByAccount, hasUnavailableSummary };
}

export function buildUnavailableAccountSummaries(
  accounts: ReadonlyArray<FinanceAccountRow>
): Record<string, AccountSummaryData | null> {
  const result: Record<string, AccountSummaryData | null> = {};
  for (const account of accounts) {
    result[account.id] = null;
  }
  return result;
}

export function getAccountSummaryPermissions(
  summary: AccountSummaryData | null | undefined
): {
  isSummaryUnavailable: boolean;
  transactionCount: string | null;
  hasTransactions: boolean;
  canDelete: boolean;
  canEditOpeningBalance: boolean;
} {
  if (!summary) {
    return {
      isSummaryUnavailable: true,
      transactionCount: null,
      hasTransactions: false,
      canDelete: false,
      canEditOpeningBalance: false,
    };
  }

  const countStr = parseNonNegativeIntegerString(summary.transactionCount);
  if (countStr === null) {
    return {
      isSummaryUnavailable: true,
      transactionCount: null,
      hasTransactions: false,
      canDelete: false,
      canEditOpeningBalance: false,
    };
  }

  const countBigInt = toExactBigInt(countStr);
  const isZero = countBigInt === BigInt(0);

  return {
    isSummaryUnavailable: false,
    transactionCount: countStr,
    hasTransactions: countBigInt > BigInt(0),
    canDelete: isZero,
    canEditOpeningBalance: isZero,
  };
}

/**
 * Computes exact integer percentage share [0..100] using BigInt only (zero floats).
 * Never throws on malformed input.
 */
export function computeExactSharePercent(
  partMinorStr: string,
  totalMinorStr: string
): number {
  const safePart = parseNonNegativeIntegerString(partMinorStr);
  const safeTotal = parseNonNegativeIntegerString(totalMinorStr);
  if (safePart === null || safeTotal === null) return 0;

  const part = toExactBigInt(safePart);
  const total = toExactBigInt(safeTotal);
  if (total <= BigInt(0) || part <= BigInt(0)) return 0;

  const pctBigInt = (part * BigInt(100)) / total;
  if (pctBigInt >= BigInt(100)) return 100;
  return Number(pctBigInt);
}

export function normalizeMonthlyCurrencyTotals(
  rpcRows: ReadonlyArray<RpcMonthlyCurrencyRow>
): {
  totals: MonthlyCurrencyTotalData[];
  hasMalformedRow: boolean;
} {
  const totals: MonthlyCurrencyTotalData[] = [];
  let hasMalformedRow = false;

  for (const row of rpcRows) {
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

    totals.push({
      currency,
      totalIncomeMinor,
      totalExpenseMinor,
      netMinor,
      transactionCount,
    });
  }

  return { totals, hasMalformedRow };
}

export function normalizeMonthlyCategoryTotals(
  rpcRows: ReadonlyArray<RpcMonthlyCategoryRow>
): {
  totals: MonthlyCategoryTotalData[];
  hasMalformedRow: boolean;
} {
  const totals: MonthlyCategoryTotalData[] = [];
  let hasMalformedRow = false;

  for (const row of rpcRows) {
    if (typeof row.currency !== "string" || !isSupportedCurrency(row.currency)) {
      hasMalformedRow = true;
      continue;
    }

    if (
      typeof row.category !== "string" ||
      !isCategoryValidForType("expense", row.category.trim())
    ) {
      hasMalformedRow = true;
      continue;
    }

    const currency = normalizeSupportedCurrency(row.currency);
    const category = row.category.trim();
    const totalExpenseMinor = parseNonNegativeIntegerString(
      row.total_expense_minor
    );
    const transactionCount = parseNonNegativeIntegerString(
      row.transaction_count
    );

    if (totalExpenseMinor === null || transactionCount === null) {
      hasMalformedRow = true;
      continue;
    }

    totals.push({
      currency,
      category,
      totalExpenseMinor,
      transactionCount,
    });
  }

  return { totals, hasMalformedRow };
}

export function resolveOutOfBoundsPageRecovery(input: {
  requestedPage: number;
  pageSize: number;
  errorCode?: string | null;
  exactCount?: number | null;
}): {
  shouldRecover: boolean;
  targetPage: number;
} {
  const { requestedPage, pageSize, errorCode, exactCount } = input;
  if (requestedPage <= 1 || pageSize <= 0) {
    return { shouldRecover: false, targetPage: Math.max(1, requestedPage) };
  }

  const validCount =
    typeof exactCount === "number" &&
    Number.isSafeInteger(exactCount) &&
    exactCount >= 0
      ? exactCount
      : null;

  const isRangeNotSatisfiable = errorCode === "PGRST103";
  const isBeyondExactCount =
    !errorCode &&
    validCount !== null &&
    validCount > 0 &&
    (requestedPage - 1) * pageSize >= validCount;

  if (!isRangeNotSatisfiable && !isBeyondExactCount) {
    return { shouldRecover: false, targetPage: requestedPage };
  }

  const targetPage =
    validCount !== null && validCount > 0
      ? Math.ceil(validCount / pageSize)
      : 1;

  return {
    shouldRecover: true,
    targetPage: Math.max(1, targetPage),
  };
}

export function mapAccountUpdateDatabaseError(
  error: { code?: string | null; message?: string | null },
  attemptedOpeningBalanceChange: boolean
): {
  message: string;
  fieldErrors?: Record<string, string>;
} {
  if (
    error.code === "23514" &&
    (attemptedOpeningBalanceChange ||
      error.message?.toLowerCase().includes("opening balance"))
  ) {
    return {
      message:
        "Opening balance cannot be changed once an account has transactions.",
      fieldErrors: {
        opening_balance:
          "Opening balance is locked because this account has transactions.",
      },
    };
  }

  return {
    message: "Unable to update account. Please try again.",
  };
}

export function groupCategoryTotalsByCurrency(
  rows: ReadonlyArray<MonthlyCategoryTotalData>
): Record<string, MonthlyCategoryTotalData[]> {
  const grouped: Record<string, MonthlyCategoryTotalData[]> = {};
  for (const row of rows) {
    if (!grouped[row.currency]) {
      grouped[row.currency] = [];
    }
    grouped[row.currency].push(row);
  }
  return grouped;
}

export function mapBudgetCreateDatabaseError(error: {
  code?: string | null;
  message?: string | null;
}): {
  message: string;
  fieldErrors?: Record<string, string>;
} {
  if (error.code === "23505") {
    return {
      message:
        "A budget already exists for this month, currency, and category. Edit the existing budget instead.",
      fieldErrors: {
        category: "A budget already exists for this category in this currency.",
      },
    };
  }

  return {
    message: "Unable to create budget. Please try again.",
  };
}

export type BudgetHealthStatus =
  | "on_track"
  | "warning"
  | "over"
  | "unavailable";

export type BudgetCategoryProgress = {
  budget: FinanceBudgetRow;
  currency: SupportedCurrency;
  category: ExpenseCategory;
  budgetMinor: string;
  spentMinor: string | null;
  remainingMinor: string | null;
  percentUsed: number | null;
  barWidthPercent: number;
  status: BudgetHealthStatus;
};

export type CurrencyBudgetSummary = {
  currency: SupportedCurrency;
  totalBudgetMinor: string;
  spentAgainstBudgetsMinor: string | null;
  remainingBudgetMinor: string | null;
  unbudgetedSpendingMinor: string | null;
  unbudgetedCategories: MonthlyCategoryTotalData[];
  items: BudgetCategoryProgress[];
};

export function classifyBudgetStatus(
  spent: bigint,
  limit: bigint
): BudgetHealthStatus {
  if (limit <= BigInt(0)) return "unavailable";
  if (spent > limit) return "over";
  // Exact cross-multiplication for >= 80% threshold (zero floating-point math)
  if (spent * BigInt(100) >= limit * BigInt(80)) return "warning";
  return "on_track";
}

export function buildMonthlyBudgetSummaries(
  budgets: ReadonlyArray<FinanceBudgetRow>,
  categoryTotals: ReadonlyArray<MonthlyCategoryTotalData>,
  isSpendingUnavailable: boolean
): CurrencyBudgetSummary[] {
  const budgetsByCurrency = new Map<SupportedCurrency, FinanceBudgetRow[]>();

  for (const budget of budgets) {
    if (
      !isSupportedCurrency(budget.currency) ||
      !isCategoryValidForType("expense", budget.category)
    ) {
      continue;
    }
    const curr = normalizeSupportedCurrency(budget.currency);
    const list = budgetsByCurrency.get(curr) ?? [];
    list.push(budget);
    budgetsByCurrency.set(curr, list);
  }

  const spendingByCurrency = new Map<
    SupportedCurrency,
    MonthlyCategoryTotalData[]
  >();
  for (const row of categoryTotals) {
    if (!isSupportedCurrency(row.currency)) continue;
    const curr = normalizeSupportedCurrency(row.currency);
    const list = spendingByCurrency.get(curr) ?? [];
    list.push(row);
    spendingByCurrency.set(curr, list);
  }

  const summaries: CurrencyBudgetSummary[] = [];
  const sortedCurrencies = Array.from(budgetsByCurrency.keys()).sort();

  for (const currency of sortedCurrencies) {
    const currencyBudgets = budgetsByCurrency.get(currency) ?? [];
    const currencySpendingRows = spendingByCurrency.get(currency) ?? [];

    const spendingByCategory = new Map<string, bigint>();
    for (const row of currencySpendingRows) {
      const parsed = parseNonNegativeIntegerString(row.totalExpenseMinor);
      if (parsed !== null) {
        spendingByCategory.set(row.category, toExactBigInt(parsed));
      }
    }

    let totalBudget = BigInt(0);
    let spentAgainstBudgets = BigInt(0);
    const budgetedCategories = new Set<string>();
    const items: BudgetCategoryProgress[] = [];

    for (const budget of currencyBudgets) {
      const limit = toExactBigInt(budget.amount_minor);
      totalBudget += limit;
      budgetedCategories.add(budget.category);

      if (isSpendingUnavailable) {
        items.push({
          budget,
          currency,
          category: budget.category as ExpenseCategory,
          budgetMinor: limit.toString(),
          spentMinor: null,
          remainingMinor: null,
          percentUsed: null,
          barWidthPercent: 0,
          status: "unavailable",
        });
        continue;
      }

      const spent = spendingByCategory.get(budget.category) ?? BigInt(0);
      spentAgainstBudgets += spent;
      const remaining = limit - spent;
      const status = classifyBudgetStatus(spent, limit);

      const pctBigInt =
        limit > BigInt(0) ? (spent * BigInt(100)) / limit : BigInt(0);
      const percentUsed =
        pctBigInt > BigInt(Number.MAX_SAFE_INTEGER)
          ? Number.MAX_SAFE_INTEGER
          : Number(pctBigInt);
      const barWidthPercent =
        spent >= limit ? 100 : Math.min(100, Math.max(0, percentUsed));

      items.push({
        budget,
        currency,
        category: budget.category as ExpenseCategory,
        budgetMinor: limit.toString(),
        spentMinor: spent.toString(),
        remainingMinor: remaining.toString(),
        percentUsed,
        barWidthPercent,
        status,
      });
    }

    let unbudgetedSpending = BigInt(0);
    const unbudgetedCategories: MonthlyCategoryTotalData[] = [];

    if (!isSpendingUnavailable) {
      for (const row of currencySpendingRows) {
        if (!budgetedCategories.has(row.category)) {
          const parsed = parseNonNegativeIntegerString(row.totalExpenseMinor);
          if (parsed !== null) {
            unbudgetedSpending += toExactBigInt(parsed);
            unbudgetedCategories.push(row);
          }
        }
      }
    }

    summaries.push({
      currency,
      totalBudgetMinor: totalBudget.toString(),
      spentAgainstBudgetsMinor: isSpendingUnavailable
        ? null
        : spentAgainstBudgets.toString(),
      remainingBudgetMinor: isSpendingUnavailable
        ? null
        : (totalBudget - spentAgainstBudgets).toString(),
      unbudgetedSpendingMinor: isSpendingUnavailable
        ? null
        : unbudgetedSpending.toString(),
      unbudgetedCategories,
      items,
    });
  }

  return summaries;
}
