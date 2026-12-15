import { z } from "zod";
import {
  formatMinorAmountForInput,
  normalizeSupportedCurrency,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  type FinanceTransactionRow,
  isTransactionCategory,
  isTransactionType,
  isValidCalendarDate,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  type TransactionType,
} from "@/lib/validations/finance";

export const CSV_EXPORT_MAX_DAYS = 366;
export const CSV_EXPORT_CHUNK_SIZE = 500;
export const CSV_EXPORT_MAX_ROWS = 10_000;

export type CsvExportAccountMeta = {
  id: string;
  name: string;
  currency: string;
  archived_at: string | null;
};

export type CsvExportParams = {
  startDate: string;
  endDate: string;
  accountId: string | null;
  type: TransactionType | null;
};

export type CsvExportParamsResult =
  | { ok: true; data: CsvExportParams }
  | { ok: false; error: string };

const uuidSchema = z.uuid();

export function calculateInclusiveDaySpan(
  startIso: string,
  endIso: string
): number | null {
  if (!isValidCalendarDate(startIso) || !isValidCalendarDate(endIso)) {
    return null;
  }
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  if (endUtc < startUtc) return -1;
  return Math.floor((endUtc - startUtc) / 86_400_000) + 1;
}

export function parseCsvExportParams(
  searchParams: URLSearchParams
): CsvExportParamsResult {
  const startDate = searchParams.get("start")?.trim() ?? "";
  const endDate = searchParams.get("end")?.trim() ?? "";

  if (!isValidCalendarDate(startDate)) {
    return {
      ok: false,
      error: "Please provide a valid start date (YYYY-MM-DD).",
    };
  }

  if (!isValidCalendarDate(endDate)) {
    return {
      ok: false,
      error: "Please provide a valid end date (YYYY-MM-DD).",
    };
  }

  const daySpan = calculateInclusiveDaySpan(startDate, endDate);
  if (daySpan === null || daySpan < 1) {
    return {
      ok: false,
      error: "End date must be on or after the start date.",
    };
  }

  if (daySpan > CSV_EXPORT_MAX_DAYS) {
    return {
      ok: false,
      error: `Date range cannot exceed ${CSV_EXPORT_MAX_DAYS} days (inclusive).`,
    };
  }

  const rawAccount = searchParams.get("account")?.trim() ?? "";
  let accountId: string | null = null;
  if (rawAccount.length > 0) {
    if (!uuidSchema.safeParse(rawAccount).success) {
      return {
        ok: false,
        error: "Invalid account filter.",
      };
    }
    accountId = rawAccount;
  }

  const rawType = searchParams.get("type")?.trim() ?? "";
  let type: TransactionType | null = null;
  if (rawType.length > 0) {
    if (!isTransactionType(rawType)) {
      return {
        ok: false,
        error: "Invalid transaction type filter.",
      };
    }
    type = rawType;
  }

  return {
    ok: true,
    data: { startDate, endDate, accountId, type },
  };
}

/**
 * Protects untrusted text cells against spreadsheet CSV formula injection
 * (including when preceded by leading spaces, tabs, or carriage returns)
 * and applies RFC 4180 quoting/escaping.
 */
export function escapeCsvCell(
  value: string,
  options?: { protectFormula?: boolean }
): string {
  const protectFormula = options?.protectFormula ?? true;
  let safe = value;

  if (protectFormula && safe.length > 0) {
    const trimmedLeading = safe.replace(/^[\s\u0000-\u001f]+/, "");
    const startsWithDangerousChar =
      /^[=+\-@\t\r]/.test(safe) || /^[=+\-@]/.test(trimmedLeading);

    if (startsWithDangerousChar) {
      safe = `'${safe}`;
    }
  }

  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }

  return safe;
}

export function buildFinanceTransactionsCsv(
  transactions: ReadonlyArray<FinanceTransactionRow>,
  accountById: ReadonlyMap<string, CsvExportAccountMeta>
): string {
  const headers = [
    "Date",
    "Type",
    "Category",
    "Account",
    "Account Status",
    "Currency",
    "Amount",
    "Description",
  ];

  const lines: string[] = [headers.join(",")];

  for (const tx of transactions) {
    const account = accountById.get(tx.account_id);
    if (!account) {
      throw new Error("Unable to resolve account for exported transaction.");
    }

    const currency: SupportedCurrency = normalizeSupportedCurrency(
      account.currency
    );
    const formattedAmount = formatMinorAmountForInput(
      tx.amount_minor,
      currency
    );
    const typeLabel = isTransactionType(tx.type)
      ? TRANSACTION_TYPE_LABELS[tx.type]
      : tx.type;
    const categoryLabel = isTransactionCategory(tx.category)
      ? TRANSACTION_CATEGORY_LABELS[tx.category]
      : tx.category;
    const accountStatus = account.archived_at ? "Archived" : "Active";

    const row = [
      escapeCsvCell(tx.transaction_date, { protectFormula: false }),
      escapeCsvCell(typeLabel, { protectFormula: false }),
      escapeCsvCell(categoryLabel, { protectFormula: false }),
      escapeCsvCell(account.name, { protectFormula: true }),
      escapeCsvCell(accountStatus, { protectFormula: false }),
      escapeCsvCell(currency, { protectFormula: false }),
      escapeCsvCell(formattedAmount, { protectFormula: false }),
      escapeCsvCell(tx.description ?? "", { protectFormula: true }),
    ];

    lines.push(row.join(","));
  }

  return `${lines.join("\r\n")}\r\n`;
}
