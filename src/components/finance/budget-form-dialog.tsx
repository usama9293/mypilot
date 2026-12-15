"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  createBudgetAction,
  type FinanceActionState,
  updateBudgetAction,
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
import { formatMonthLabel } from "@/lib/finance/reporting";
import {
  EXPENSE_CATEGORIES,
  type FinanceBudgetRow,
  isCategoryValidForType,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

const initialState: FinanceActionState = {
  status: "idle",
};

type BudgetFormDialogProps = {
  budget: FinanceBudgetRow | null;
  defaultMonthIso: string;
  defaultCurrency: SupportedCurrency;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

export function BudgetFormDialog({
  budget,
  defaultMonthIso,
  defaultCurrency,
  onClose,
  onSuccess,
}: BudgetFormDialogProps) {
  const isEditing = budget !== null;
  const action = isEditing ? updateBudgetAction : createBudgetAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const handledSuccessRef = useRef(false);

  const initialCurrency: SupportedCurrency | null = (() => {
    if (budget) {
      return isSupportedCurrency(budget.currency) ? budget.currency : null;
    }
    return isSupportedCurrency(defaultCurrency)
      ? defaultCurrency
      : DEFAULT_FINANCE_CURRENCY;
  })();

  const [selectedCurrency, setSelectedCurrency] = useState<SupportedCurrency>(
    initialCurrency ?? DEFAULT_FINANCE_CURRENCY
  );

  const activeCurrency: SupportedCurrency | null = isEditing
    ? initialCurrency
    : selectedCurrency;

  const isInvalidBudgetConfig =
    isEditing &&
    (activeCurrency === null ||
      !isCategoryValidForType("expense", budget.category));

  const minorDigits = activeCurrency
    ? getCurrencyMinorUnitDigits(activeCurrency)
    : null;

  const initialAmountInput = (() => {
    if (!budget || !activeCurrency) return "";
    try {
      return formatMinorAmountForInput(budget.amount_minor, activeCurrency);
    } catch {
      return "";
    }
  })();

  const editMonthIso = budget ? budget.budget_month.slice(0, 7) : "";

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ?? (isEditing ? "Budget updated." : "Budget created.")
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
      aria-labelledby="budget-dialog-title"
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
              id="budget-dialog-title"
              className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
            >
              {isEditing ? "Edit budget" : "Set monthly budget"}
            </h2>
            <p className="mt-1 text-[14px] text-[#A7B0BC]">
              {isEditing
                ? "Update the spending limit. Month, currency, and category are locked."
                : "Set a category spending limit for a specific month and currency."}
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

        {isInvalidBudgetConfig ? (
          <div className="mt-6 space-y-4">
            <div role="alert" className="fin-alert fin-alert-warning">
              <span>
                This budget has an unsupported currency or category
                configuration and cannot be edited safely.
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
              <input type="hidden" name="id" value={budget.id} />
            ) : null}

            {state.status === "error" && state.message ? (
              <div role="alert" className="fin-alert fin-alert-error">
                <span>{state.message}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="budget-month" className="fin-field-label">
                  Month <span className="text-[#F87171]">*</span>
                </label>
                {isEditing ? (
                  <input
                    id="budget-month"
                    type="text"
                    readOnly
                    disabled
                    value={formatMonthLabel(editMonthIso)}
                    className="fin-control"
                  />
                ) : (
                  <>
                    <input
                      id="budget-month"
                      name="month"
                      type="month"
                      required
                      defaultValue={defaultMonthIso}
                      disabled={isPending}
                      aria-invalid={Boolean(state.fieldErrors?.month)}
                      aria-describedby={
                        state.fieldErrors?.month
                          ? "budget-month-error"
                          : undefined
                      }
                      className="fin-control"
                    />
                    {state.fieldErrors?.month ? (
                      <p
                        id="budget-month-error"
                        className="mt-1.5 text-[13px] text-[#F87171]"
                      >
                        {state.fieldErrors.month}
                      </p>
                    ) : null}
                  </>
                )}
              </div>

              <div>
                <label htmlFor="budget-currency" className="fin-field-label">
                  Currency <span className="text-[#F87171]">*</span>
                </label>
                {isEditing && activeCurrency ? (
                  <input
                    id="budget-currency"
                    type="text"
                    readOnly
                    disabled
                    value={CURRENCY_LABELS[activeCurrency]}
                    className="fin-control"
                  />
                ) : (
                  <>
                    <select
                      id="budget-currency"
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
                          ? "budget-currency-error"
                          : undefined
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
                        id="budget-currency-error"
                        className="mt-1.5 text-[13px] text-[#F87171]"
                      >
                        {state.fieldErrors.currency}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="budget-category" className="fin-field-label">
                Expense category <span className="text-[#F87171]">*</span>
              </label>
              {isEditing ? (
                <>
                  <input
                    id="budget-category"
                    type="text"
                    readOnly
                    disabled
                    value={
                      isCategoryValidForType("expense", budget.category)
                        ? TRANSACTION_CATEGORY_LABELS[budget.category]
                        : budget.category
                    }
                    aria-describedby="budget-immutable-help"
                    className="fin-control"
                  />
                  <p
                    id="budget-immutable-help"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    Month, currency, and category cannot be changed after
                    creation.
                  </p>
                </>
              ) : (
                <>
                  <select
                    id="budget-category"
                    name="category"
                    defaultValue="food"
                    disabled={isPending}
                    aria-invalid={Boolean(state.fieldErrors?.category)}
                    aria-describedby={
                      state.fieldErrors?.category
                        ? "budget-category-error"
                        : undefined
                    }
                    className="fin-control"
                  >
                    {EXPENSE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {TRANSACTION_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                  {state.fieldErrors?.category ? (
                    <p
                      id="budget-category-error"
                      className="mt-1.5 text-[13px] text-[#F87171]"
                    >
                      {state.fieldErrors.category}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div>
              <label htmlFor="budget-amount" className="fin-field-label">
                Budget limit{activeCurrency ? ` (${activeCurrency})` : ""}{" "}
                <span className="text-[#F87171]">*</span>
              </label>
              <input
                id="budget-amount"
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
                    ? "budget-amount-error"
                    : "budget-amount-help"
                }
                className="fin-control"
              />
              {state.fieldErrors?.amount ? (
                <p
                  id="budget-amount-error"
                  className="mt-1.5 text-[13px] text-[#F87171]"
                >
                  {state.fieldErrors.amount}
                </p>
              ) : (
                <p
                  id="budget-amount-help"
                  className="mt-1.5 text-[12px] text-[#A7B0BC]"
                >
                  {minorDigits === 0
                    ? `${activeCurrency} uses whole units (no decimals).`
                    : `Positive limit, up to ${minorDigits} decimal places for ${activeCurrency}.`}
                </p>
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
                  "Save budget"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
