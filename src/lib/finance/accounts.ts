import type { FinanceAccountRow } from "@/lib/validations/finance";

export type EmbeddedTransactionCount =
  | ReadonlyArray<{ count?: unknown }>
  | { count?: unknown }
  | null
  | undefined;

export type FinanceAccountWithEmbeddedCount = FinanceAccountRow & {
  finance_transactions?: EmbeddedTransactionCount;
};

/**
 * Extracts the exact PostgREST aggregate transaction count for an account.
 * Returns `null` whenever the embedded count is missing, malformed, negative,
 * or not a safe integer — never coerces an unavailable count to `0`.
 */
export function extractEmbeddedTransactionCount(
  embedded: EmbeddedTransactionCount
): number | null {
  let rawCount: unknown;

  if (Array.isArray(embedded)) {
    if (embedded.length === 0) {
      return null;
    }
    const first = embedded[0];
    if (typeof first !== "object" || first === null) {
      return null;
    }
    rawCount = (first as { count?: unknown }).count;
  } else if (typeof embedded === "object" && embedded !== null) {
    rawCount = (embedded as { count?: unknown }).count;
  } else {
    return null;
  }

  if (
    typeof rawCount !== "number" ||
    !Number.isSafeInteger(rawCount) ||
    rawCount < 0
  ) {
    return null;
  }

  return rawCount;
}

export function normalizeFinanceAccountsWithCounts(
  rows: ReadonlyArray<FinanceAccountWithEmbeddedCount>
): {
  accounts: FinanceAccountRow[];
  transactionCountByAccount: Record<string, number | null>;
  hasUnavailableCount: boolean;
} {
  const accounts: FinanceAccountRow[] = [];
  const transactionCountByAccount: Record<string, number | null> = {};
  let hasUnavailableCount = false;

  for (const row of rows) {
    const { finance_transactions, ...account } = row;
    accounts.push(account);

    const count = extractEmbeddedTransactionCount(finance_transactions);
    transactionCountByAccount[account.id] = count;
    if (count === null) {
      hasUnavailableCount = true;
    }
  }

  return { accounts, transactionCountByAccount, hasUnavailableCount };
}

export function buildUnavailableTransactionCounts(
  accounts: ReadonlyArray<FinanceAccountRow>
): Record<string, number | null> {
  const counts: Record<string, number | null> = {};
  for (const account of accounts) {
    counts[account.id] = null;
  }
  return counts;
}

export function getAccountTransactionPermissions(
  count: number | null | undefined
): {
  transactionCount: number | null;
  isCountUnavailable: boolean;
  hasTransactions: boolean;
  canDelete: boolean;
  canEditOpeningBalance: boolean;
} {
  const transactionCount =
    typeof count === "number" && Number.isSafeInteger(count) && count >= 0
      ? count
      : null;
  const isCountUnavailable = transactionCount === null;
  const hasTransactions = transactionCount !== null && transactionCount > 0;

  return {
    transactionCount,
    isCountUnavailable,
    hasTransactions,
    canDelete: transactionCount === 0,
    canEditOpeningBalance: transactionCount === 0,
  };
}
