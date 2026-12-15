import { z } from "zod";
import {
  DEFAULT_FINANCE_CURRENCY,
  parseMajorAmountToMinor,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import type { Tables } from "@/types/database";

export type FinanceAccountRow = Tables<"finance_accounts">;
export type FinanceBudgetRow = Tables<"finance_budgets">;
export type FinanceTransactionRow = Tables<"finance_transactions">;
export type FinanceRecurringRuleRow = Tables<"finance_recurring_rules">;
export type FinanceRecurringOccurrenceRow =
  Tables<"finance_recurring_occurrences">;

export const ACCOUNT_TYPES = ["cash", "bank", "digital_wallet"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Cash",
  bank: "Bank Account",
  digital_wallet: "Digital Wallet",
};

export const ACCOUNT_FILTERS = [
  "active",
  "cash",
  "bank",
  "digital_wallet",
  "archived",
] as const;

export type AccountFilter = (typeof ACCOUNT_FILTERS)[number];

export const ACCOUNT_FILTER_LABELS: Record<AccountFilter, string> = {
  active: "All active",
  cash: "Cash",
  bank: "Bank",
  digital_wallet: "Digital Wallets",
  archived: "Archived",
};

export const TRANSACTION_TYPES = ["income", "expense"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: "Income",
  expense: "Expense",
};

export const INCOME_CATEGORIES = ["salary", "other"] as const;
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];

export const EXPENSE_CATEGORIES = [
  "food",
  "transport",
  "shopping",
  "bills",
  "health",
  "education",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const ALL_TRANSACTION_CATEGORIES = [
  "food",
  "transport",
  "shopping",
  "bills",
  "health",
  "education",
  "salary",
  "other",
] as const;
export type TransactionCategory = (typeof ALL_TRANSACTION_CATEGORIES)[number];

export const TRANSACTION_CATEGORY_LABELS: Record<TransactionCategory, string> =
  {
    food: "Food",
    transport: "Transport",
    shopping: "Shopping",
    bills: "Bills",
    health: "Health",
    education: "Education",
    salary: "Salary",
    other: "Other",
  };

export const FINANCE_TRANSACTIONS_PAGE_SIZE = 25;
export const FINANCE_TRANSACTIONS_MAX_PAGE = 100_000;

export function getCategoriesForTransactionType(
  type: TransactionType
): readonly TransactionCategory[] {
  return type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

export function isCategoryValidForType(
  type: TransactionType,
  category: string
): category is TransactionCategory {
  return (getCategoriesForTransactionType(type) as readonly string[]).includes(
    category
  );
}

export function isTransactionType(value: string): value is TransactionType {
  return (TRANSACTION_TYPES as readonly string[]).includes(value);
}

export function isTransactionCategory(
  value: string
): value is TransactionCategory {
  return (ALL_TRANSACTION_CATEGORIES as readonly string[]).includes(value);
}

export function isValidCalendarDate(isoDate: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) {
    return false;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function isValidYearMonth(monthIso: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1900 && year <= 2100 && month >= 1 && month <= 12;
}

const accountNameSchema = z
  .string()
  .trim()
  .min(1, "Account name is required.")
  .max(100, "Account name must be 100 characters or fewer.");

const accountTypeSchema = z.enum(ACCOUNT_TYPES, {
  error: "Please select a valid account type.",
});

const currencySchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(
    z.enum(SUPPORTED_CURRENCIES, {
      error: "Please select a supported currency.",
    })
  );

export const createAccountSchema = z
  .object({
    name: accountNameSchema,
    account_type: accountTypeSchema,
    currency: currencySchema.default(DEFAULT_FINANCE_CURRENCY),
    opening_balance: z
      .string()
      .trim()
      .default("0")
      .transform((value) => (value === "" ? "0" : value)),
  })
  .superRefine((data, ctx) => {
    const parsed = parseMajorAmountToMinor(
      data.opening_balance,
      data.currency,
      {
        allowNegative: true,
        allowZero: true,
      }
    );
    if (!parsed.ok) {
      ctx.addIssue({
        code: "custom",
        path: ["opening_balance"],
        message: parsed.error,
      });
    }
  })
  .transform((data) => {
    const parsed = parseMajorAmountToMinor(
      data.opening_balance,
      data.currency,
      {
        allowNegative: true,
        allowZero: true,
      }
    );
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return {
      name: data.name,
      account_type: data.account_type,
      currency: data.currency as SupportedCurrency,
      opening_balance_minor: parsed.safeNumber,
    };
  });

export const updateAccountBaseSchema = z.object({
  id: z.uuid("Invalid account identifier."),
  name: accountNameSchema,
  account_type: accountTypeSchema,
  opening_balance: z
    .string()
    .trim()
    .transform((value) => (value === "" ? "0" : value))
    .optional(),
});

export const archiveAccountSchema = z.object({
  id: z.uuid("Invalid account identifier."),
  archived: z.boolean(),
});

export const deleteAccountSchema = z.object({
  id: z.uuid("Invalid account identifier."),
});

const transactionTypeSchema = z.enum(TRANSACTION_TYPES, {
  error: "Please select income or expense.",
});

const transactionCategorySchema = z.enum(ALL_TRANSACTION_CATEGORIES, {
  error: "Please select a valid category.",
});

const transactionDateSchema = z
  .string()
  .trim()
  .refine((value) => isValidCalendarDate(value), {
    message: "Please enter a valid transaction date (YYYY-MM-DD).",
  });

const transactionDescriptionSchema = z
  .string()
  .trim()
  .max(500, "Description must be 500 characters or fewer.")
  .transform((value) => (value.length === 0 ? null : value));

const transactionAmountRawSchema = z
  .string()
  .trim()
  .min(1, "Amount is required.");

function validateTransactionCategoryMatch(
  data: { type: TransactionType; category: TransactionCategory },
  ctx: z.RefinementCtx
) {
  if (!isCategoryValidForType(data.type, data.category)) {
    ctx.addIssue({
      code: "custom",
      path: ["category"],
      message:
        data.type === "income"
          ? "Income transactions only support Salary or Other."
          : "Selected category is not valid for expense transactions.",
    });
  }
}

export const createTransactionBaseSchema = z
  .object({
    account_id: z.uuid("Please select a valid account."),
    type: transactionTypeSchema,
    category: transactionCategorySchema,
    amount: transactionAmountRawSchema,
    transaction_date: transactionDateSchema,
    description: transactionDescriptionSchema,
  })
  .superRefine(validateTransactionCategoryMatch);

// account_id is intentionally omitted: transaction account_id is immutable after creation.
export const updateTransactionBaseSchema = z
  .object({
    id: z.uuid("Invalid transaction identifier."),
    type: transactionTypeSchema,
    category: transactionCategorySchema,
    amount: transactionAmountRawSchema,
    transaction_date: transactionDateSchema,
    description: transactionDescriptionSchema,
  })
  .superRefine(validateTransactionCategoryMatch);

export const deleteTransactionSchema = z.object({
  id: z.uuid("Invalid transaction identifier."),
});

const budgetMonthSchema = z
  .string()
  .trim()
  .refine((value) => isValidYearMonth(value), {
    message: "Please select a valid month (YYYY-MM).",
  });

const expenseCategorySchema = z.enum(EXPENSE_CATEGORIES, {
  error: "Please select a valid expense category.",
});

export const createBudgetSchema = z
  .object({
    month: budgetMonthSchema,
    currency: currencySchema.default(DEFAULT_FINANCE_CURRENCY),
    category: expenseCategorySchema,
    amount: transactionAmountRawSchema,
  })
  .superRefine((data, ctx) => {
    const parsed = parseMajorAmountToMinor(data.amount, data.currency, {
      allowNegative: false,
      allowZero: false,
    });
    if (!parsed.ok) {
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: parsed.error,
      });
    }
  })
  .transform((data) => {
    const parsed = parseMajorAmountToMinor(data.amount, data.currency, {
      allowNegative: false,
      allowZero: false,
    });
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }
    return {
      budget_month: `${data.month}-01`,
      currency: data.currency as SupportedCurrency,
      category: data.category,
      amount_minor: parsed.safeNumber,
    };
  });

// month, currency, and category are intentionally omitted: immutable after creation.
export const updateBudgetSchema = z.object({
  id: z.uuid("Invalid budget identifier."),
  amount: transactionAmountRawSchema,
});

export const deleteBudgetSchema = z.object({
  id: z.uuid("Invalid budget identifier."),
});

export const RECURRING_FREQUENCIES = ["daily", "weekly", "monthly"] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

export function isRecurringFrequency(
  value: string
): value is RecurringFrequency {
  return (RECURRING_FREQUENCIES as readonly string[]).includes(value);
}

const recurringFrequencySchema = z.enum(RECURRING_FREQUENCIES, {
  error: "Please select a valid frequency.",
});

const recurringStartDateSchema = z
  .string()
  .trim()
  .refine((value) => isValidCalendarDate(value), {
    message: "Please select a valid start date.",
  });

const recurringEndDateSchema = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? null : value))
  .refine((value) => value === null || isValidCalendarDate(value), {
    message: "Please select a valid end date.",
  });

function validateRecurringDateOrder(
  data: { start_date: string; end_date: string | null },
  ctx: z.RefinementCtx
) {
  if (data.end_date !== null && data.end_date < data.start_date) {
    ctx.addIssue({
      code: "custom",
      path: ["end_date"],
      message: "End date cannot be earlier than start date.",
    });
  }
}

// user_id and next_due_date are intentionally omitted: database-managed via auth.uid() and trigger.
export const createRecurringRuleBaseSchema = z
  .object({
    account_id: z.uuid("Please select a valid account."),
    type: transactionTypeSchema,
    category: transactionCategorySchema,
    amount: transactionAmountRawSchema,
    description: transactionDescriptionSchema,
    frequency: recurringFrequencySchema,
    start_date: recurringStartDateSchema,
    end_date: recurringEndDateSchema,
  })
  .superRefine((data, ctx) => {
    validateTransactionCategoryMatch(data, ctx);
    validateRecurringDateOrder(data, ctx);
  });

// account_id, user_id, and next_due_date are intentionally omitted: immutable / database-managed.
export const updateRecurringRuleBaseSchema = z
  .object({
    id: z.uuid("Invalid recurring rule identifier."),
    type: transactionTypeSchema,
    category: transactionCategorySchema,
    amount: transactionAmountRawSchema,
    description: transactionDescriptionSchema,
    frequency: recurringFrequencySchema,
    start_date: recurringStartDateSchema,
    end_date: recurringEndDateSchema,
  })
  .superRefine((data, ctx) => {
    validateTransactionCategoryMatch(data, ctx);
    validateRecurringDateOrder(data, ctx);
  });

export const toggleRecurringRulePauseSchema = z.object({
  id: z.uuid("Invalid recurring rule identifier."),
  is_paused: z.boolean(),
});

export const deleteRecurringRuleSchema = z.object({
  id: z.uuid("Invalid recurring rule identifier."),
});

export const recurringOccurrenceActionSchema = z.object({
  id: z.uuid("Invalid recurring occurrence identifier."),
});

export function validateRecurringStartDateForCreate(
  startDateIso: string,
  localTodayIso: string
): { ok: true } | { ok: false; error: string } {
  if (!isValidCalendarDate(startDateIso)) {
    return { ok: false, error: "Please select a valid start date." };
  }
  if (startDateIso < localTodayIso) {
    return {
      ok: false,
      error: "Start date must be today or in the future.",
    };
  }
  return { ok: true };
}

export function validateRecurringStartDateForUpdate(
  nextStartDateIso: string,
  existingStartDateIso: string,
  localTodayIso: string
): { ok: true } | { ok: false; error: string } {
  if (!isValidCalendarDate(nextStartDateIso)) {
    return { ok: false, error: "Please select a valid start date." };
  }
  // Existing historical start_date is allowed when left unchanged.
  if (nextStartDateIso === existingStartDateIso) {
    return { ok: true };
  }
  if (nextStartDateIso < localTodayIso) {
    return {
      ok: false,
      error: "Start date cannot be moved into the past.",
    };
  }
  return { ok: true };
}

export type FinanceLedgerFilters = {
  month: string;
  accountId: string | null;
  type: TransactionType | null;
  category: TransactionCategory | null;
  page: number;
};

const uuidSchema = z.uuid();

function getFirstParam(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parseFinanceLedgerQueryParams(
  searchParams: Record<string, string | string[] | undefined>,
  defaultMonthIso: string
): FinanceLedgerFilters {
  const rawMonth = getFirstParam(searchParams.month)?.trim();
  const month =
    rawMonth && isValidYearMonth(rawMonth) ? rawMonth : defaultMonthIso;

  const rawAccount = getFirstParam(searchParams.account)?.trim();
  const accountId =
    rawAccount && uuidSchema.safeParse(rawAccount).success ? rawAccount : null;

  const rawType = getFirstParam(searchParams.type)?.trim();
  const type = rawType && isTransactionType(rawType) ? rawType : null;

  const rawCategory = getFirstParam(searchParams.category)?.trim();
  let category: TransactionCategory | null =
    rawCategory && isTransactionCategory(rawCategory) ? rawCategory : null;

  // If both type and category are specified in URL, ignore incompatible category.
  if (type && category && !isCategoryValidForType(type, category)) {
    category = null;
  }

  const rawPage = getFirstParam(searchParams.page)?.trim();
  let page = 1;
  if (rawPage && /^\d+$/.test(rawPage)) {
    const parsedPage = Number.parseInt(rawPage, 10);
    if (Number.isFinite(parsedPage) && parsedPage >= 1) {
      page = Math.min(parsedPage, FINANCE_TRANSACTIONS_MAX_PAGE);
    } else if (rawPage.replace(/^0+/, "").length > 0) {
      page = FINANCE_TRANSACTIONS_MAX_PAGE;
    }
  }

  return {
    month,
    accountId,
    type,
    category,
    page,
  };
}

export function extractFinanceFieldErrors(
  issues: z.ZodIssue[]
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  return fieldErrors;
}

export function isAccountType(value: string): value is AccountType {
  return (ACCOUNT_TYPES as readonly string[]).includes(value);
}
