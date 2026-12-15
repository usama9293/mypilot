"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  createTransactionAction,
  type FinanceActionState,
  updateTransactionAction,
} from "@/app/actions/finance";
import {
  formatMinorAmountForInput,
  getCurrencyInputPlaceholder,
  getCurrencyMinorUnitDigits,
  isSupportedCurrency,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  type FinanceAccountRow,
  type FinanceTransactionRow,
  getCategoriesForTransactionType,
  isCategoryValidForType,
  isTransactionCategory,
  isTransactionType,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  TRANSACTION_TYPES,
  type TransactionCategory,
  type TransactionType,
} from "@/lib/validations/finance";

const initialState: FinanceActionState = {
  status: "idle",
};

type TransactionFormDialogProps = {
  transaction: FinanceTransactionRow | null;
  accounts: FinanceAccountRow[];
  defaultDateIso: string;
  defaultAccountId?: string | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

export function TransactionFormDialog({
  transaction,
  accounts,
  defaultDateIso,
  defaultAccountId,
  onClose,
  onSuccess,
}: TransactionFormDialogProps) {
  const isEditing = transaction !== null;
  const action = isEditing ? updateTransactionAction : createTransactionAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.archived_at === null),
    [accounts]
  );

  const accountById = useMemo(() => {
    const map = new Map<string, FinanceAccountRow>();
    for (const account of accounts) {
      map.set(account.id, account);
    }
    return map;
  }, [accounts]);

  const initialAccountId = (() => {
    if (transaction) return transaction.account_id;
    if (
      defaultAccountId &&
      activeAccounts.some((a) => a.id === defaultAccountId)
    ) {
      return defaultAccountId;
    }
    return activeAccounts[0]?.id ?? "";
  })();

  const initialType: TransactionType =
    transaction && isTransactionType(transaction.type)
      ? transaction.type
      : "expense";

  const initialCategory: TransactionCategory = (() => {
    if (
      transaction &&
      isTransactionCategory(transaction.category) &&
      isCategoryValidForType(initialType, transaction.category)
    ) {
      return transaction.category;
    }
    return getCategoriesForTransactionType(initialType)[0];
  })();

  const [selectedAccountId, setSelectedAccountId] =
    useState<string>(initialAccountId);
  const [selectedType, setSelectedType] =
    useState<TransactionType>(initialType);
  const [selectedCategory, setSelectedCategory] =
    useState<TransactionCategory>(initialCategory);

  const resolvedAccount = accountById.get(
    isEditing ? transaction.account_id : selectedAccountId
  );

  // Never silently assume PKR when an account or its currency cannot be resolved.
  const activeCurrency: SupportedCurrency | null =
    resolvedAccount && isSupportedCurrency(resolvedAccount.currency)
      ? resolvedAccount.currency
      : null;

  const isAccountUnavailable = !resolvedAccount || activeCurrency === null;
  const minorDigits = activeCurrency
    ? getCurrencyMinorUnitDigits(activeCurrency)
    : null;
  const availableCategories = getCategoriesForTransactionType(selectedType);

  const initialAmountInput = (() => {
    if (!transaction || !activeCurrency) return "";
    try {
      return formatMinorAmountForInput(
        transaction.amount_minor,
        activeCurrency
      );
    } catch {
      return "";
    }
  })();

  function handleTypeChange(nextType: TransactionType) {
    setSelectedType(nextType);
    if (!isCategoryValidForType(nextType, selectedCategory)) {
      setSelectedCategory(getCategoriesForTransactionType(nextType)[0]);
    }
  }

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ??
          (isEditing ? "Transaction updated." : "Transaction recorded.")
      );
      onClose();
    }
  }, [state, isEditing, onClose, onSuccess]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPending) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPending, onClose]);

  const canSubmit = isEditing
    ? !isAccountUnavailable
    : activeAccounts.length > 0 && !isAccountUnavailable;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-dialog-title"
      className="fin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose();
        }
      }}
    >
      <div className="fin-modal-panel">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="transaction-dialog-title"
              className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
            >
              {isEditing ? "Edit transaction" : "Record transaction"}
            </h2>
            <p className="mt-1 text-[14px] text-[#A7B0BC]">
              {isEditing
                ? "Update transaction details. The linked account cannot be changed."
                : "Log an income or expense against one of your active accounts."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close dialog"
            className="fin-icon-btn"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>

        {isEditing && isAccountUnavailable ? (
          <div className="mt-6 space-y-4">
            <div role="alert" className="fin-alert fin-alert-warning">
              <span>
                Account unavailable. This transaction&apos;s account and
                currency could not be verified, so editing is disabled to
                prevent amount formatting errors. Close this dialog and refresh
                the page.
              </span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="fin-btn fin-btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form action={formAction} noValidate className="mt-6 space-y-4">
            {isEditing ? (
              <input type="hidden" name="id" value={transaction.id} />
            ) : null}

            {state.status === "error" && state.message ? (
              <div role="alert" className="fin-alert fin-alert-error">
                <span>{state.message}</span>
              </div>
            ) : null}

            <div>
              <label htmlFor="tx-account" className="fin-field-label">
                Account <span className="text-[#F87171]">*</span>
              </label>
              {isEditing ? (
                <>
                  <input
                    id="tx-account"
                    type="text"
                    readOnly
                    disabled
                    value={
                      resolvedAccount
                        ? `${resolvedAccount.name} (${resolvedAccount.currency})${resolvedAccount.archived_at ? " · Archived" : ""}`
                        : "Account unavailable"
                    }
                    aria-describedby="tx-account-locked"
                    className="fin-control"
                  />
                  <p
                    id="tx-account-locked"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    Account cannot be changed after creation.
                  </p>
                </>
              ) : (
                <>
                  <select
                    id="tx-account"
                    name="account_id"
                    value={selectedAccountId}
                    onChange={(event) =>
                      setSelectedAccountId(event.target.value)
                    }
                    disabled={isPending || activeAccounts.length === 0}
                    aria-invalid={Boolean(state.fieldErrors?.account_id)}
                    aria-describedby={
                      state.fieldErrors?.account_id
                        ? "tx-account-error"
                        : undefined
                    }
                    className="fin-control"
                  >
                    {activeAccounts.length === 0 ? (
                      <option value="">No active accounts available</option>
                    ) : (
                      activeAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} ({account.currency})
                        </option>
                      ))
                    )}
                  </select>
                  {state.fieldErrors?.account_id ? (
                    <p
                      id="tx-account-error"
                      className="mt-1.5 text-[13px] text-[#F87171]"
                    >
                      {state.fieldErrors.account_id}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tx-type" className="fin-field-label">
                  Type <span className="text-[#F87171]">*</span>
                </label>
                <select
                  id="tx-type"
                  name="type"
                  value={selectedType}
                  onChange={(event) => {
                    if (isTransactionType(event.target.value)) {
                      handleTypeChange(event.target.value);
                    }
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(state.fieldErrors?.type)}
                  className="fin-control"
                >
                  {TRANSACTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {TRANSACTION_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
                {state.fieldErrors?.type ? (
                  <p className="mt-1.5 text-[13px] text-[#F87171]">
                    {state.fieldErrors.type}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="tx-category" className="fin-field-label">
                  Category <span className="text-[#F87171]">*</span>
                </label>
                <select
                  id="tx-category"
                  name="category"
                  value={selectedCategory}
                  onChange={(event) => {
                    if (isTransactionCategory(event.target.value)) {
                      setSelectedCategory(event.target.value);
                    }
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(state.fieldErrors?.category)}
                  aria-describedby={
                    state.fieldErrors?.category
                      ? "tx-category-error"
                      : undefined
                  }
                  className="fin-control"
                >
                  {availableCategories.map((category) => (
                    <option key={category} value={category}>
                      {TRANSACTION_CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </select>
                {state.fieldErrors?.category ? (
                  <p
                    id="tx-category-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {state.fieldErrors.category}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tx-amount" className="fin-field-label">
                  Amount{activeCurrency ? ` (${activeCurrency})` : ""}{" "}
                  <span className="text-[#F87171]">*</span>
                </label>
                <input
                  id="tx-amount"
                  name="amount"
                  type="text"
                  required
                  autoFocus
                  inputMode={minorDigits === 0 ? "numeric" : "decimal"}
                  defaultValue={initialAmountInput}
                  disabled={isPending || !activeCurrency}
                  placeholder={
                    activeCurrency
                      ? getCurrencyInputPlaceholder(activeCurrency)
                      : ""
                  }
                  aria-invalid={Boolean(state.fieldErrors?.amount)}
                  aria-describedby={
                    state.fieldErrors?.amount
                      ? "tx-amount-error"
                      : "tx-amount-help"
                  }
                  className="fin-control"
                />
                {state.fieldErrors?.amount ? (
                  <p
                    id="tx-amount-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {state.fieldErrors.amount}
                  </p>
                ) : (
                  <p
                    id="tx-amount-help"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    {!activeCurrency
                      ? "Select an active account to determine currency precision."
                      : minorDigits === 0
                        ? `${activeCurrency} uses whole units (no decimals).`
                        : `Positive amount, up to ${minorDigits} decimal places.`}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="tx-date" className="fin-field-label">
                  Date <span className="text-[#F87171]">*</span>
                </label>
                <input
                  id="tx-date"
                  name="transaction_date"
                  type="date"
                  required
                  defaultValue={transaction?.transaction_date ?? defaultDateIso}
                  disabled={isPending}
                  aria-invalid={Boolean(state.fieldErrors?.transaction_date)}
                  aria-describedby={
                    state.fieldErrors?.transaction_date
                      ? "tx-date-error"
                      : undefined
                  }
                  className="fin-control"
                />
                {state.fieldErrors?.transaction_date ? (
                  <p
                    id="tx-date-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {state.fieldErrors.transaction_date}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="tx-description" className="fin-field-label">
                Description{" "}
                <span className="font-normal text-[#A7B0BC]">(optional)</span>
              </label>
              <textarea
                id="tx-description"
                name="description"
                rows={2}
                maxLength={500}
                defaultValue={transaction?.description ?? ""}
                disabled={isPending}
                placeholder="e.g., Groceries, monthly rent, freelance invoice…"
                aria-invalid={Boolean(state.fieldErrors?.description)}
                aria-describedby={
                  state.fieldErrors?.description
                    ? "tx-description-error"
                    : undefined
                }
                className="fin-control resize-y"
              />
              {state.fieldErrors?.description ? (
                <p
                  id="tx-description-error"
                  className="mt-1.5 text-[13px] text-[#F87171]"
                >
                  {state.fieldErrors.description}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="fin-btn fin-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || !canSubmit}
                className="fin-btn fin-btn-primary"
              >
                {isPending ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                    />
                    {isEditing ? "Saving…" : "Recording…"}
                  </>
                ) : isEditing ? (
                  "Save changes"
                ) : (
                  "Record transaction"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
