import {
  formatMinorAmount,
  isSupportedCurrency,
  type ParseAmountResult,
  parseMajorAmountToMinor,
} from "@/lib/finance/currency";
import {
  type FinanceAccountRow,
  type FinanceRecurringRuleRow,
  isRecurringFrequency,
  RECURRING_FREQUENCY_LABELS,
  type RecurringFrequency,
  type TransactionCategory,
  type TransactionType,
} from "@/lib/validations/finance";
import type { TablesInsert } from "@/types/database";

export type RecurringRuleStatus =
  | "active"
  | "paused"
  | "ended"
  | "account_archived";

export type RecurringRuleStatusMeta = {
  label: string;
  badgeClass: string;
};

export type RecurringDatabaseError = {
  code?: string | null;
  message?: string | null;
};

export type MappedRecurringError = {
  message: string;
  fieldErrors?: Record<string, string>;
};

/**
 * Narrow insert payload explicitly excluding database-managed / restricted columns:
 * next_due_date, user_id, id, created_at, updated_at.
 *
 * The generated TablesInsert<"finance_recurring_rules"> type marks next_due_date
 * as required because the column is NOT NULL with initialization handled by the
 * BEFORE INSERT trigger (and authenticated lacks INSERT grant on next_due_date).
 */
export type SafeRecurringRuleInsertPayload = Omit<
  TablesInsert<"finance_recurring_rules">,
  "next_due_date" | "user_id" | "id" | "created_at" | "updated_at"
>;

export type SafeRecurringRuleUpdatePayload = {
  type: TransactionType;
  category: TransactionCategory;
  amount_minor: number;
  description: string | null;
  frequency: RecurringFrequency;
  start_date: string;
  end_date: string | null;
};

export function getRecurringFrequencyLabel(frequency: string): string {
  return isRecurringFrequency(frequency)
    ? RECURRING_FREQUENCY_LABELS[frequency]
    : frequency;
}

export function classifyRecurringRuleStatus(input: {
  rule: Pick<FinanceRecurringRuleRow, "is_paused" | "end_date" | "next_due_date">;
  account: Pick<FinanceAccountRow, "archived_at"> | null | undefined;
  localTodayIso: string;
}): RecurringRuleStatus {
  const { rule, account, localTodayIso } = input;

  if (account && account.archived_at !== null) {
    return "account_archived";
  }

  if (
    rule.end_date !== null &&
    (rule.end_date < localTodayIso || rule.next_due_date > rule.end_date)
  ) {
    return "ended";
  }

  if (rule.is_paused) {
    return "paused";
  }

  return "active";
}

export function getRecurringRuleStatusMeta(
  status: RecurringRuleStatus
): RecurringRuleStatusMeta {
  switch (status) {
    case "account_archived":
      return {
        label: "Account archived",
        badgeClass: "fin-badge fin-badge-archived",
      };
    case "ended":
      return {
        label: "Ended",
        badgeClass: "fin-badge",
      };
    case "paused":
      return {
        label: "Paused",
        badgeClass: "fin-badge fin-badge-archived",
      };
    case "active":
    default:
      return {
        label: "Active",
        badgeClass: "fin-badge fin-badge-income",
      };
  }
}

export function parseRecurringAmountToMinor(
  rawAmount: string,
  currency: string
): ParseAmountResult {
  return parseMajorAmountToMinor(rawAmount, currency, {
    allowNegative: false,
    allowZero: false,
  });
}

export function formatRecurringAmount(
  amountMinor: bigint | number | string,
  currency: string
): string {
  if (!isSupportedCurrency(currency)) {
    return "Amount unavailable";
  }
  try {
    return formatMinorAmount(amountMinor, currency);
  } catch {
    return `${currency} —`;
  }
}

export function buildSafeRecurringRuleInsertPayload(input: {
  account_id: string;
  type: TransactionType;
  category: TransactionCategory;
  amount_minor: number;
  description: string | null;
  frequency: RecurringFrequency;
  start_date: string;
  end_date: string | null;
  is_paused?: boolean;
}): SafeRecurringRuleInsertPayload {
  const payload: SafeRecurringRuleInsertPayload = {
    account_id: input.account_id,
    type: input.type,
    category: input.category,
    amount_minor: input.amount_minor,
    description: input.description,
    frequency: input.frequency,
    start_date: input.start_date,
    end_date: input.end_date,
  };

  if (typeof input.is_paused === "boolean") {
    payload.is_paused = input.is_paused;
  }

  return payload;
}

export function buildSafeRecurringRuleUpdatePayload(input: {
  type: TransactionType;
  category: TransactionCategory;
  amount_minor: number;
  description: string | null;
  frequency: RecurringFrequency;
  start_date: string;
  end_date: string | null;
}): SafeRecurringRuleUpdatePayload {
  return {
    type: input.type,
    category: input.category,
    amount_minor: input.amount_minor,
    description: input.description,
    frequency: input.frequency,
    start_date: input.start_date,
    end_date: input.end_date,
  };
}

export function mapRecurringRuleDatabaseError(
  error: RecurringDatabaseError | null | undefined,
  context: "create" | "update" | "pause" | "delete"
): MappedRecurringError {
  const code = error?.code ?? "";
  const msg = (error?.message ?? "").toLowerCase();

  if (code === "23514") {
    if (msg.includes("archived")) {
      return {
        message:
          "Archived accounts cannot receive new recurring rules. Restore the account or select an active one.",
        fieldErrors: {
          account_id: "This account is archived.",
        },
      };
    }

    if (msg.includes("start_date")) {
      const startMsg =
        context === "update"
          ? "Start date cannot be moved into the past."
          : "Start date must be today or in the future.";
      return {
        message: startMsg,
        fieldErrors: {
          start_date: startMsg,
        },
      };
    }

    if (msg.includes("end_date")) {
      return {
        message: "End date cannot be earlier than start date.",
        fieldErrors: {
          end_date: "End date cannot be earlier than start date.",
        },
      };
    }

    if (msg.includes("type_category")) {
      return {
        message: "Selected category is not valid for this transaction type.",
        fieldErrors: {
          category: "Selected category is not valid for this transaction type.",
        },
      };
    }

    if (msg.includes("amount_minor")) {
      return {
        message: "Amount must be greater than zero and within supported limits.",
        fieldErrors: {
          amount: "Amount must be greater than zero and within supported limits.",
        },
      };
    }
  }

  if (code === "23503") {
    return {
      message: "Selected account was not found.",
      fieldErrors: {
        account_id: "Please select a valid account.",
      },
    };
  }

  if (code === "42501") {
    return {
      message: "You do not have permission to perform this action.",
    };
  }

  switch (context) {
    case "create":
      return {
        message: "Unable to create recurring rule. Please try again.",
      };
    case "update":
      return {
        message: "Unable to update recurring rule. Please try again.",
      };
    case "pause":
      return {
        message: "Unable to update recurring rule status. Please try again.",
      };
    case "delete":
    default:
      return {
        message: "Unable to delete recurring rule. Please try again.",
      };
  }
}

export function mapRecurringOccurrenceRpcError(
  error: RecurringDatabaseError | null | undefined,
  action: "confirm" | "skip"
): string {
  const code = error?.code ?? "";
  const msg = (error?.message ?? "").toLowerCase();

  if (code === "23514") {
    if (msg.includes("archived")) {
      return "This account is archived. Restore the account to confirm this transaction, or skip the pending occurrence.";
    }
    if (msg.includes("skipped")) {
      return "This pending occurrence was already skipped and cannot be confirmed.";
    }
    if (msg.includes("confirmed")) {
      return "This occurrence was already confirmed and cannot be skipped.";
    }
  }

  if (code === "P0002") {
    return "Pending occurrence was not found or is no longer available.";
  }

  if (code === "42501") {
    return "You must be signed in to manage pending recurring transactions.";
  }

  return action === "confirm"
    ? "Unable to confirm recurring transaction. Please try again."
    : "Unable to skip recurring transaction. Please try again.";
}
