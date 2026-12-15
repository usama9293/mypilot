"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  normalizeSupportedCurrency,
  parseMajorAmountToMinor,
  toExactBigInt,
} from "@/lib/finance/currency";
import {
  buildSafeRecurringRuleInsertPayload,
  buildSafeRecurringRuleUpdatePayload,
  mapRecurringOccurrenceRpcError,
  mapRecurringRuleDatabaseError,
  parseRecurringAmountToMinor,
} from "@/lib/finance/recurring";
import {
  getLocalFinanceDateContext,
  mapAccountUpdateDatabaseError,
  mapBudgetCreateDatabaseError,
} from "@/lib/finance/reporting";
import {
  archiveAccountSchema,
  createAccountSchema,
  createBudgetSchema,
  createRecurringRuleBaseSchema,
  createTransactionBaseSchema,
  deleteAccountSchema,
  deleteBudgetSchema,
  deleteRecurringRuleSchema,
  deleteTransactionSchema,
  extractFinanceFieldErrors,
  recurringOccurrenceActionSchema,
  toggleRecurringRulePauseSchema,
  updateAccountBaseSchema,
  updateBudgetSchema,
  updateRecurringRuleBaseSchema,
  updateTransactionBaseSchema,
  validateRecurringStartDateForCreate,
  validateRecurringStartDateForUpdate,
} from "@/lib/validations/finance";
import type { TablesInsert } from "@/types/database";
import { createClient } from "@/utils/supabase/server";

export type FinanceActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

async function getAuthenticatedClient() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return { supabase, user };
}

export async function createAccountAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create accounts.",
    };
  }

  const parsed = createAccountSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    account_type: String(formData.get("account_type") ?? ""),
    currency: String(formData.get("currency") ?? ""),
    opening_balance: String(formData.get("opening_balance") ?? "0"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const { name, account_type, currency, opening_balance_minor } = parsed.data;

  // Never pass user_id, id, created_at, or updated_at:
  // database DEFAULT auth.uid(), gen_random_uuid(), now(), and RLS enforce ownership.
  const { error } = await auth.supabase.from("finance_accounts").insert({
    name,
    account_type,
    currency,
    opening_balance_minor,
  });

  if (error) {
    return {
      status: "error",
      message: "Unable to create account. Please try again.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Account created.",
  };
}

export async function updateAccountAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to edit accounts.",
    };
  }

  const rawOpeningBalance = formData.get("opening_balance");
  const parsed = updateAccountBaseSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    name: String(formData.get("name") ?? ""),
    account_type: String(formData.get("account_type") ?? ""),
    opening_balance:
      typeof rawOpeningBalance === "string" ? rawOpeningBalance : undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const { id, name, account_type, opening_balance } = parsed.data;

  // Fetch existing account (for immutable currency & opening balance comparison)
  // and check whether any transactions exist for this account.
  const [
    { data: existingAccount, error: accountError },
    { data: existingTx, error: txCheckError },
  ] = await Promise.all([
    auth.supabase
      .from("finance_accounts")
      .select("id, currency, opening_balance_minor")
      .eq("id", id)
      .maybeSingle(),
    auth.supabase
      .from("finance_transactions")
      .select("id")
      .eq("account_id", id)
      .limit(1),
  ]);

  if (accountError || txCheckError) {
    return {
      status: "error",
      message: "Unable to verify account details. Please try again.",
    };
  }

  if (!existingAccount) {
    return {
      status: "error",
      message: "Account not found or you do not have permission to edit it.",
    };
  }

  const hasTransactions = (existingTx?.length ?? 0) > 0;
  let accountCurrency: string;
  try {
    accountCurrency = normalizeSupportedCurrency(existingAccount.currency);
  } catch {
    return {
      status: "error",
      message: "Account has an unsupported currency configuration.",
    };
  }

  const updatePayload: {
    name: string;
    account_type: "cash" | "bank" | "digital_wallet";
    opening_balance_minor?: number;
  } = {
    name,
    account_type,
  };

  if (opening_balance !== undefined) {
    const parsedBalance = parseMajorAmountToMinor(
      opening_balance,
      accountCurrency,
      {
        allowNegative: true,
        allowZero: true,
      }
    );

    if (!parsedBalance.ok) {
      return {
        status: "error",
        message: "Please review the highlighted fields.",
        fieldErrors: { opening_balance: parsedBalance.error },
      };
    }

    const existingMinorBigInt = toExactBigInt(
      existingAccount.opening_balance_minor
    );

    if (hasTransactions) {
      if (parsedBalance.bigintValue !== existingMinorBigInt) {
        return {
          status: "error",
          message:
            "Opening balance cannot be changed once an account has transactions.",
          fieldErrors: {
            opening_balance:
              "Opening balance is locked because this account has transactions.",
          },
        };
      }
    } else {
      updatePayload.opening_balance_minor = parsedBalance.safeNumber;
    }
  }

  // Never include currency, id, user_id, created_at, or updated_at in UPDATE.
  const { data, error } = await auth.supabase
    .from("finance_accounts")
    .update(updatePayload)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    const mapped = mapAccountUpdateDatabaseError(
      error,
      updatePayload.opening_balance_minor !== undefined
    );
    return {
      status: "error",
      message: mapped.message,
      ...(mapped.fieldErrors ? { fieldErrors: mapped.fieldErrors } : {}),
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Account not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Account updated.",
  };
}

export async function archiveAccountAction(input: {
  id: string;
  archived: boolean;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update accounts.",
    };
  }

  const parsed = archiveAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid archive request.",
    };
  }

  const { id, archived } = parsed.data;

  const { data, error } = await auth.supabase
    .from("finance_accounts")
    .update({
      archived_at: archived ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to update account archive status. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Account not found or you do not have permission to update it.",
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");

  return {
    status: "success",
    message: archived
      ? "Account archived. Archived accounts cannot receive new transactions."
      : "Account restored.",
  };
}

export async function deleteAccountAction(input: {
  id: string;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete accounts.",
    };
  }

  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  const { id } = parsed.data;

  const { data, error } = await auth.supabase
    .from("finance_accounts")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23001" || error.code === "23503") {
      return {
        status: "error",
        message:
          "This account has existing transactions and cannot be deleted. Archive it instead to preserve your history.",
      };
    }

    return {
      status: "error",
      message: "Unable to delete account. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Account not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Account deleted.",
  };
}

export async function createTransactionAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to record transactions.",
    };
  }

  const parsed = createTransactionBaseSchema.safeParse({
    account_id: String(formData.get("account_id") ?? ""),
    type: String(formData.get("type") ?? ""),
    category: String(formData.get("category") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    transaction_date: String(formData.get("transaction_date") ?? ""),
    description: String(formData.get("description") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const { account_id, type, category, amount, transaction_date, description } =
    parsed.data;

  // Verify account ownership via RLS and fetch its immutable currency & archive status.
  const { data: account, error: accountError } = await auth.supabase
    .from("finance_accounts")
    .select("id, currency, archived_at")
    .eq("id", account_id)
    .maybeSingle();

  if (accountError) {
    return {
      status: "error",
      message: "Unable to verify the selected account. Please try again.",
    };
  }

  if (!account) {
    return {
      status: "error",
      message: "Selected account was not found.",
      fieldErrors: {
        account_id: "Please select a valid account.",
      },
    };
  }

  if (account.archived_at !== null) {
    return {
      status: "error",
      message:
        "Archived accounts cannot receive new transactions. Restore the account or choose an active one.",
      fieldErrors: {
        account_id: "This account is archived.",
      },
    };
  }

  let accountCurrency: string;
  try {
    accountCurrency = normalizeSupportedCurrency(account.currency);
  } catch {
    return {
      status: "error",
      message: "Selected account has an unsupported currency configuration.",
    };
  }

  const parsedAmount = parseMajorAmountToMinor(amount, accountCurrency, {
    allowNegative: false,
    allowZero: false,
  });

  if (!parsedAmount.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        amount: parsedAmount.error,
      },
    };
  }

  // Never pass user_id, id, created_at, or updated_at:
  // database DEFAULT auth.uid(), gen_random_uuid(), now(), RLS, and triggers enforce integrity.
  const { error: insertError } = await auth.supabase
    .from("finance_transactions")
    .insert({
      account_id,
      type,
      amount_minor: parsedAmount.safeNumber,
      category,
      transaction_date,
      description,
    });

  if (insertError) {
    if (
      insertError.code === "23514" &&
      insertError.message?.toLowerCase().includes("archived")
    ) {
      return {
        status: "error",
        message:
          "This account was archived and cannot receive new transactions. Please choose an active account.",
        fieldErrors: {
          account_id: "This account is archived.",
        },
      };
    }

    return {
      status: "error",
      message: "Unable to record transaction. Please try again.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: type === "income" ? "Income recorded." : "Expense recorded.",
  };
}

export async function updateTransactionAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update transactions.",
    };
  }

  // account_id is never accepted or updated on existing transactions.
  const parsed = updateTransactionBaseSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    type: String(formData.get("type") ?? ""),
    category: String(formData.get("category") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    transaction_date: String(formData.get("transaction_date") ?? ""),
    description: String(formData.get("description") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const { id, type, category, amount, transaction_date, description } =
    parsed.data;

  // Fetch existing transaction under RLS to resolve its immutable account_id.
  const { data: existingTx, error: txLookupError } = await auth.supabase
    .from("finance_transactions")
    .select("id, account_id")
    .eq("id", id)
    .maybeSingle();

  if (txLookupError) {
    return {
      status: "error",
      message: "Unable to verify transaction details. Please try again.",
    };
  }

  if (!existingTx) {
    return {
      status: "error",
      message:
        "Transaction not found or you do not have permission to edit it.",
    };
  }

  const { data: account, error: accountError } = await auth.supabase
    .from("finance_accounts")
    .select("id, currency")
    .eq("id", existingTx.account_id)
    .maybeSingle();

  if (accountError || !account) {
    return {
      status: "error",
      message: "Unable to verify the transaction's account currency.",
    };
  }

  let accountCurrency: string;
  try {
    accountCurrency = normalizeSupportedCurrency(account.currency);
  } catch {
    return {
      status: "error",
      message: "Account has an unsupported currency configuration.",
    };
  }

  const parsedAmount = parseMajorAmountToMinor(amount, accountCurrency, {
    allowNegative: false,
    allowZero: false,
  });

  if (!parsedAmount.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        amount: parsedAmount.error,
      },
    };
  }

  // Never include account_id, id, user_id, created_at, or updated_at in UPDATE.
  const { data, error: updateError } = await auth.supabase
    .from("finance_transactions")
    .update({
      type,
      amount_minor: parsedAmount.safeNumber,
      category,
      transaction_date,
      description,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return {
      status: "error",
      message: "Unable to update transaction. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Transaction not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Transaction updated.",
  };
}

export async function deleteTransactionAction(input: {
  id: string;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete transactions.",
    };
  }

  const parsed = deleteTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  const { id } = parsed.data;

  const { data, error } = await auth.supabase
    .from("finance_transactions")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to delete transaction. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Transaction not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Transaction deleted.",
  };
}

export async function createBudgetAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create budgets.",
    };
  }

  const parsed = createBudgetSchema.safeParse({
    month: String(formData.get("month") ?? ""),
    currency: String(formData.get("currency") ?? ""),
    category: String(formData.get("category") ?? ""),
    amount: String(formData.get("amount") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const { budget_month, currency, category, amount_minor } = parsed.data;

  // Never pass user_id, id, created_at, or updated_at:
  // database DEFAULT auth.uid(), gen_random_uuid(), now(), and RLS enforce ownership.
  const { error } = await auth.supabase.from("finance_budgets").insert({
    budget_month,
    currency,
    category,
    amount_minor,
  });

  if (error) {
    const mapped = mapBudgetCreateDatabaseError(error);
    return {
      status: "error",
      message: mapped.message,
      ...(mapped.fieldErrors ? { fieldErrors: mapped.fieldErrors } : {}),
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Budget created.",
  };
}

export async function updateBudgetAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update budgets.",
    };
  }

  // budget_month, currency, and category are immutable after creation.
  const parsed = updateBudgetSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    amount: String(formData.get("amount") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const { id, amount } = parsed.data;

  const { data: existingBudget, error: lookupError } = await auth.supabase
    .from("finance_budgets")
    .select("id, currency")
    .eq("id", id)
    .maybeSingle();

  if (lookupError) {
    return {
      status: "error",
      message: "Unable to verify budget details. Please try again.",
    };
  }

  if (!existingBudget) {
    return {
      status: "error",
      message: "Budget not found or you do not have permission to edit it.",
    };
  }

  let budgetCurrency: string;
  try {
    budgetCurrency = normalizeSupportedCurrency(existingBudget.currency);
  } catch {
    return {
      status: "error",
      message: "Budget has an unsupported currency configuration.",
    };
  }

  const parsedAmount = parseMajorAmountToMinor(amount, budgetCurrency, {
    allowNegative: false,
    allowZero: false,
  });

  if (!parsedAmount.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        amount: parsedAmount.error,
      },
    };
  }

  // Update only amount_minor; never pass budget_month, currency, category, user_id, or timestamps.
  const { data, error: updateError } = await auth.supabase
    .from("finance_budgets")
    .update({
      amount_minor: parsedAmount.safeNumber,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return {
      status: "error",
      message: "Unable to update budget. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Budget not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Budget updated.",
  };
}

export async function deleteBudgetAction(input: {
  id: string;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete budgets.",
    };
  }

  const parsed = deleteBudgetSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  const { id } = parsed.data;

  const { data, error } = await auth.supabase
    .from("finance_budgets")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      status: "error",
      message: "Unable to delete budget. Please try again.",
    };
  }

  if (!data) {
    return {
      status: "error",
      message: "Budget not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/finance");

  return {
    status: "success",
    message: "Budget deleted.",
  };
}

export async function createRecurringRuleAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to create recurring rules.",
    };
  }

  // Never accept user_id or next_due_date from client input.
  const parsed = createRecurringRuleBaseSchema.safeParse({
    account_id: String(formData.get("account_id") ?? ""),
    type: String(formData.get("type") ?? ""),
    category: String(formData.get("category") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    description: String(formData.get("description") ?? ""),
    frequency: String(formData.get("frequency") ?? ""),
    start_date: String(formData.get("start_date") ?? ""),
    end_date: String(formData.get("end_date") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const {
    account_id,
    type,
    category,
    amount,
    description,
    frequency,
    start_date,
    end_date,
  } = parsed.data;

  // Resolve user timezone and verify account ownership/active status in parallel under RLS.
  const [
    { data: profile },
    { data: account, error: accountError },
  ] = await Promise.all([
    auth.supabase
      .from("profiles")
      .select("timezone")
      .eq("id", auth.user.id)
      .maybeSingle(),
    auth.supabase
      .from("finance_accounts")
      .select("id, currency, archived_at")
      .eq("id", account_id)
      .maybeSingle(),
  ]);

  const localTodayIso = getLocalFinanceDateContext(profile?.timezone).todayIso;
  const startDateCheck = validateRecurringStartDateForCreate(
    start_date,
    localTodayIso
  );
  if (!startDateCheck.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        start_date: startDateCheck.error,
      },
    };
  }

  if (accountError) {
    return {
      status: "error",
      message: "Unable to verify the selected account. Please try again.",
    };
  }

  if (!account) {
    return {
      status: "error",
      message: "Selected account was not found.",
      fieldErrors: {
        account_id: "Please select a valid account.",
      },
    };
  }

  if (account.archived_at !== null) {
    return {
      status: "error",
      message:
        "Archived accounts cannot receive new recurring rules. Restore the account or choose an active one.",
      fieldErrors: {
        account_id: "This account is archived.",
      },
    };
  }

  let accountCurrency: string;
  try {
    accountCurrency = normalizeSupportedCurrency(account.currency);
  } catch {
    return {
      status: "error",
      message: "Selected account has an unsupported currency configuration.",
    };
  }

  const parsedAmount = parseRecurringAmountToMinor(amount, accountCurrency);
  if (!parsedAmount.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        amount: parsedAmount.error,
      },
    };
  }

  // Omit next_due_date, user_id, id, created_at, and updated_at:
  // database triggers and DEFAULT auth.uid() initialize them under column-level grants.
  const insertPayload = buildSafeRecurringRuleInsertPayload({
    account_id,
    type,
    category,
    amount_minor: parsedAmount.safeNumber,
    description,
    frequency,
    start_date,
    end_date,
  });

  const { error: insertError } = await auth.supabase
    .from("finance_recurring_rules")
    .insert(insertPayload as TablesInsert<"finance_recurring_rules">);

  if (insertError) {
    const mapped = mapRecurringRuleDatabaseError(insertError, "create");
    return {
      status: "error",
      message: mapped.message,
      ...(mapped.fieldErrors ? { fieldErrors: mapped.fieldErrors } : {}),
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");

  return {
    status: "success",
    message: "Recurring rule created.",
  };
}

export async function updateRecurringRuleAction(
  _prevState: FinanceActionState,
  formData: FormData
): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update recurring rules.",
    };
  }

  // account_id, user_id, and next_due_date are never accepted on update.
  const parsed = updateRecurringRuleBaseSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    type: String(formData.get("type") ?? ""),
    category: String(formData.get("category") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    description: String(formData.get("description") ?? ""),
    frequency: String(formData.get("frequency") ?? ""),
    start_date: String(formData.get("start_date") ?? ""),
    end_date: String(formData.get("end_date") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFinanceFieldErrors(parsed.error.issues),
    };
  }

  const {
    id,
    type,
    category,
    amount,
    description,
    frequency,
    start_date,
    end_date,
  } = parsed.data;

  const [
    { data: profile },
    { data: existingRule, error: ruleLookupError },
  ] = await Promise.all([
    auth.supabase
      .from("profiles")
      .select("timezone")
      .eq("id", auth.user.id)
      .maybeSingle(),
    auth.supabase
      .from("finance_recurring_rules")
      .select("id, account_id, start_date")
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (ruleLookupError) {
    return {
      status: "error",
      message: "Unable to verify recurring rule details. Please try again.",
    };
  }

  if (!existingRule) {
    return {
      status: "error",
      message:
        "Recurring rule not found or you do not have permission to edit it.",
    };
  }

  const localTodayIso = getLocalFinanceDateContext(profile?.timezone).todayIso;
  const startDateCheck = validateRecurringStartDateForUpdate(
    start_date,
    existingRule.start_date,
    localTodayIso
  );
  if (!startDateCheck.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        start_date: startDateCheck.error,
      },
    };
  }

  const { data: account, error: accountError } = await auth.supabase
    .from("finance_accounts")
    .select("id, currency")
    .eq("id", existingRule.account_id)
    .maybeSingle();

  if (accountError || !account) {
    return {
      status: "error",
      message: "Unable to resolve the recurring rule's account currency.",
    };
  }

  let accountCurrency: string;
  try {
    accountCurrency = normalizeSupportedCurrency(account.currency);
  } catch {
    return {
      status: "error",
      message: "Associated account has an unsupported currency configuration.",
    };
  }

  const parsedAmount = parseRecurringAmountToMinor(amount, accountCurrency);
  if (!parsedAmount.ok) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: {
        amount: parsedAmount.error,
      },
    };
  }

  const updatePayload = buildSafeRecurringRuleUpdatePayload({
    type,
    category,
    amount_minor: parsedAmount.safeNumber,
    description,
    frequency,
    start_date,
    end_date,
  });

  const { data, error: updateError } = await auth.supabase
    .from("finance_recurring_rules")
    .update(updatePayload)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (updateError) {
    const mapped = mapRecurringRuleDatabaseError(updateError, "update");
    return {
      status: "error",
      message: mapped.message,
      ...(mapped.fieldErrors ? { fieldErrors: mapped.fieldErrors } : {}),
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Recurring rule not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");

  return {
    status: "success",
    message: "Recurring rule updated.",
  };
}

export async function toggleRecurringRulePauseAction(input: {
  id: string;
  is_paused: boolean;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to update recurring rules.",
    };
  }

  const parsed = toggleRecurringRulePauseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid pause request.",
    };
  }

  const { id, is_paused } = parsed.data;

  const { data, error } = await auth.supabase
    .from("finance_recurring_rules")
    .update({ is_paused })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    const mapped = mapRecurringRuleDatabaseError(error, "pause");
    return {
      status: "error",
      message: mapped.message,
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Recurring rule not found or you do not have permission to update it.",
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");

  return {
    status: "success",
    message: is_paused ? "Recurring rule paused." : "Recurring rule resumed.",
  };
}

export async function deleteRecurringRuleAction(input: {
  id: string;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to delete recurring rules.",
    };
  }

  const parsed = deleteRecurringRuleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid delete request.",
    };
  }

  const { id } = parsed.data;

  const { data, error } = await auth.supabase
    .from("finance_recurring_rules")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    const mapped = mapRecurringRuleDatabaseError(error, "delete");
    return {
      status: "error",
      message: mapped.message,
    };
  }

  if (!data) {
    return {
      status: "error",
      message:
        "Recurring rule not found or you do not have permission to delete it.",
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");

  return {
    status: "success",
    message:
      "Recurring rule deleted. Previously confirmed transactions remain in your ledger.",
  };
}

export async function confirmRecurringOccurrenceAction(input: {
  id: string;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to confirm recurring transactions.",
    };
  }

  const parsed = recurringOccurrenceActionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid confirmation request.",
    };
  }

  // Always create the transaction through the SECURITY DEFINER RPC using the snapshot.
  const { error } = await auth.supabase.rpc(
    "confirm_finance_recurring_occurrence",
    { p_occurrence_id: parsed.data.id }
  );

  if (error) {
    return {
      status: "error",
      message: mapRecurringOccurrenceRpcError(error, "confirm"),
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");
  revalidatePath("/finance/analytics");

  return {
    status: "success",
    message: "Recurring transaction confirmed and added to your ledger.",
  };
}

export async function skipRecurringOccurrenceAction(input: {
  id: string;
}): Promise<FinanceActionState> {
  const auth = await getAuthenticatedClient();
  if (!auth) {
    return {
      status: "error",
      message: "You must be signed in to skip recurring transactions.",
    };
  }

  const parsed = recurringOccurrenceActionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid skip request.",
    };
  }

  const { error } = await auth.supabase.rpc(
    "skip_finance_recurring_occurrence",
    { p_occurrence_id: parsed.data.id }
  );

  if (error) {
    return {
      status: "error",
      message: mapRecurringOccurrenceRpcError(error, "skip"),
    };
  }

  revalidatePath("/finance");
  revalidatePath("/finance/recurring");

  return {
    status: "success",
    message: "Pending occurrence skipped.",
  };
}
