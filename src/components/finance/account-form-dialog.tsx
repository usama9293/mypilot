"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  createAccountAction,
  type FinanceActionState,
  updateAccountAction,
} from "@/app/actions/finance";
import {
  CURRENCY_LABELS,
  DEFAULT_FINANCE_CURRENCY,
  formatMinorAmountForInput,
  getCurrencyInputPlaceholder,
  getCurrencyMinorUnitDigits,
  isSupportedCurrency,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  type AccountSummaryData,
  getAccountSummaryPermissions,
} from "@/lib/finance/reporting";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  type FinanceAccountRow,
} from "@/lib/validations/finance";

const initialState: FinanceActionState = {
  status: "idle",
};

type AccountFormDialogProps = {
  account: FinanceAccountRow | null;
  accountSummary: AccountSummaryData | null;
  defaultCurrency: SupportedCurrency;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

export function AccountFormDialog({
  account,
  accountSummary,
  defaultCurrency,
  onClose,
  onSuccess,
}: AccountFormDialogProps) {
  const isEditing = account !== null;
  const action = isEditing ? updateAccountAction : createAccountAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  const initialCurrency: SupportedCurrency = (() => {
    if (account && isSupportedCurrency(account.currency)) {
      return account.currency;
    }
    return isSupportedCurrency(defaultCurrency)
      ? defaultCurrency
      : DEFAULT_FINANCE_CURRENCY;
  })();

  const [selectedCurrency, setSelectedCurrency] =
    useState<SupportedCurrency>(initialCurrency);

  const activeCurrency: SupportedCurrency = isEditing
    ? initialCurrency
    : selectedCurrency;

  const minorDigits = getCurrencyMinorUnitDigits(activeCurrency);
  const { isSummaryUnavailable, canEditOpeningBalance } =
    getAccountSummaryPermissions(accountSummary);
  const openingBalanceLocked = isEditing && !canEditOpeningBalance;

  const initialOpeningBalanceInput = (() => {
    if (!account) return "";
    try {
      return formatMinorAmountForInput(
        account.opening_balance_minor,
        initialCurrency
      );
    } catch {
      return "";
    }
  })();

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ?? (isEditing ? "Account updated." : "Account created.")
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-dialog-title"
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
              id="account-dialog-title"
              className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
            >
              {isEditing ? "Edit account" : "Create account"}
            </h2>
            <p className="mt-1 text-[14px] text-[#A7B0BC]">
              {isEditing
                ? "Update account details. Currency is locked after creation."
                : "Add a cash, bank, or digital wallet account to track in MyPilot."}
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

        <form action={formAction} noValidate className="mt-6 space-y-4">
          {isEditing ? (
            <input type="hidden" name="id" value={account.id} />
          ) : null}

          {state.status === "error" && state.message ? (
            <div role="alert" className="fin-alert fin-alert-error">
              <span>{state.message}</span>
            </div>
          ) : null}

          <div>
            <label htmlFor="account-name" className="fin-field-label">
              Account name <span className="text-[#F87171]">*</span>
            </label>
            <input
              id="account-name"
              name="name"
              type="text"
              required
              autoFocus
              maxLength={100}
              defaultValue={account?.name ?? ""}
              disabled={isPending}
              placeholder="e.g., Main Bank, Daily Cash, SadaPay"
              aria-invalid={Boolean(state.fieldErrors?.name)}
              aria-describedby={
                state.fieldErrors?.name ? "account-name-error" : undefined
              }
              className="fin-control"
            />
            {state.fieldErrors?.name ? (
              <p
                id="account-name-error"
                className="mt-1.5 text-[13px] text-[#F87171]"
              >
                {state.fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="account-type" className="fin-field-label">
                Account type
              </label>
              <select
                id="account-type"
                name="account_type"
                defaultValue={account?.account_type ?? "bank"}
                disabled={isPending}
                aria-invalid={Boolean(state.fieldErrors?.account_type)}
                aria-describedby={
                  state.fieldErrors?.account_type
                    ? "account-type-error"
                    : undefined
                }
                className="fin-control"
              >
                {ACCOUNT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {ACCOUNT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
              {state.fieldErrors?.account_type ? (
                <p
                  id="account-type-error"
                  className="mt-1.5 text-[13px] text-[#F87171]"
                >
                  {state.fieldErrors.account_type}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="account-currency" className="fin-field-label">
                Currency
              </label>
              {isEditing ? (
                <>
                  <input
                    id="account-currency"
                    type="text"
                    readOnly
                    disabled
                    value={CURRENCY_LABELS[activeCurrency]}
                    aria-describedby="account-currency-locked"
                    className="fin-control"
                  />
                  <p
                    id="account-currency-locked"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    Currency cannot be changed after creation.
                  </p>
                </>
              ) : (
                <>
                  <select
                    id="account-currency"
                    name="currency"
                    value={selectedCurrency}
                    onChange={(event) => {
                      const next = event.target.value;
                      if (isSupportedCurrency(next)) {
                        setSelectedCurrency(next);
                      }
                    }}
                    disabled={isPending}
                    aria-invalid={Boolean(state.fieldErrors?.currency)}
                    aria-describedby={
                      state.fieldErrors?.currency
                        ? "account-currency-error"
                        : "account-currency-help"
                    }
                    className="fin-control"
                  >
                    {SUPPORTED_CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {CURRENCY_LABELS[code]}
                      </option>
                    ))}
                  </select>
                  {state.fieldErrors?.currency ? (
                    <p
                      id="account-currency-error"
                      className="mt-1.5 text-[13px] text-[#F87171]"
                    >
                      {state.fieldErrors.currency}
                    </p>
                  ) : (
                    <p
                      id="account-currency-help"
                      className="mt-1.5 text-[12px] text-[#A7B0BC]"
                    >
                      Cannot be changed once created.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="account-opening-balance" className="fin-field-label">
              Opening balance ({activeCurrency})
            </label>
            {openingBalanceLocked ? (
              <>
                <input
                  id="account-opening-balance"
                  type="text"
                  readOnly
                  disabled
                  value={initialOpeningBalanceInput}
                  aria-describedby="account-opening-balance-locked"
                  className="fin-control"
                />
                <p
                  id="account-opening-balance-locked"
                  className="mt-1.5 text-[12px] text-[#A7B0BC]"
                >
                  {isSummaryUnavailable
                    ? "Opening balance is locked because this account's transaction count could not be verified."
                    : "Opening balance is locked because this account already has transactions."}
                </p>
              </>
            ) : (
              <>
                <input
                  id="account-opening-balance"
                  name="opening_balance"
                  type="text"
                  inputMode={minorDigits === 0 ? "numeric" : "decimal"}
                  defaultValue={initialOpeningBalanceInput}
                  disabled={isPending}
                  placeholder={getCurrencyInputPlaceholder(activeCurrency)}
                  aria-invalid={Boolean(state.fieldErrors?.opening_balance)}
                  aria-describedby={
                    state.fieldErrors?.opening_balance
                      ? "account-opening-balance-error"
                      : "account-opening-balance-help"
                  }
                  className="fin-control"
                />
                {state.fieldErrors?.opening_balance ? (
                  <p
                    id="account-opening-balance-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {state.fieldErrors.opening_balance}
                  </p>
                ) : (
                  <p
                    id="account-opening-balance-help"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    {minorDigits === 0
                      ? `${activeCurrency} uses whole units (no decimals). Leave blank for 0.`
                      : `Up to ${minorDigits} decimal places for ${activeCurrency}. Negative values allowed. Leave blank for 0.`}
                  </p>
                )}
              </>
            )}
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
              disabled={isPending}
              className="fin-btn fin-btn-primary"
            >
              {isPending ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                  />
                  {isEditing ? "Saving…" : "Creating…"}
                </>
              ) : isEditing ? (
                "Save changes"
              ) : (
                "Create account"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
