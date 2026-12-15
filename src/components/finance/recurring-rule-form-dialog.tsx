"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  createRecurringRuleAction,
  type FinanceActionState,
  updateRecurringRuleAction,
} from "@/app/actions/finance";
import {
  formatMinorAmountForInput,
  getCurrencyInputPlaceholder,
  getCurrencyMinorUnitDigits,
  isSupportedCurrency,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import { parseRecurringAmountToMinor } from "@/lib/finance/recurring";
import {
  type FinanceAccountRow,
  type FinanceRecurringRuleRow,
  getCategoriesForTransactionType,
  isCategoryValidForType,
  isRecurringFrequency,
  isTransactionCategory,
  isTransactionType,
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_LABELS,
  type RecurringFrequency,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  TRANSACTION_TYPES,
  type TransactionCategory,
  type TransactionType,
  validateRecurringStartDateForCreate,
  validateRecurringStartDateForUpdate,
} from "@/lib/validations/finance";

const initialState: FinanceActionState = {
  status: "idle",
};

type RecurringRuleFormDialogProps = {
  rule: FinanceRecurringRuleRow | null;
  accounts: FinanceAccountRow[];
  localTodayIso: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

export function RecurringRuleFormDialog({
  rule,
  accounts,
  localTodayIso,
  onClose,
  onSuccess,
}: RecurringRuleFormDialogProps) {
  const isEditing = rule !== null;
  const action = isEditing
    ? updateRecurringRuleAction
    : createRecurringRuleAction;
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

  const initialAccountId = isEditing
    ? rule.account_id
    : (activeAccounts[0]?.id ?? "");

  const initialType: TransactionType =
    rule && isTransactionType(rule.type) ? rule.type : "expense";

  const initialCategory: TransactionCategory = (() => {
    if (
      rule &&
      isTransactionCategory(rule.category) &&
      isCategoryValidForType(initialType, rule.category)
    ) {
      return rule.category;
    }
    return getCategoriesForTransactionType(initialType)[0];
  })();

  const initialFrequency: RecurringFrequency =
    rule && isRecurringFrequency(rule.frequency) ? rule.frequency : "monthly";

  const [selectedAccountId, setSelectedAccountId] =
    useState<string>(initialAccountId);
  const [selectedType, setSelectedType] =
    useState<TransactionType>(initialType);
  const [selectedCategory, setSelectedCategory] =
    useState<TransactionCategory>(initialCategory);
  const [selectedFrequency, setSelectedFrequency] =
    useState<RecurringFrequency>(initialFrequency);
  const [startDate, setStartDate] = useState<string>(
    rule ? rule.start_date : localTodayIso
  );
  const [endDate, setEndDate] = useState<string>(rule?.end_date ?? "");
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});

  const resolvedAccount = accountById.get(
    isEditing ? rule.account_id : selectedAccountId
  );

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
    if (!rule || !activeCurrency) return "";
    try {
      return formatMinorAmountForInput(rule.amount_minor, activeCurrency);
    } catch {
      return "";
    }
  })();

  const [amountInput, setAmountInput] = useState<string>(initialAmountInput);

  function handleTypeChange(nextType: TransactionType) {
    setSelectedType(nextType);
    if (!isCategoryValidForType(nextType, selectedCategory)) {
      setSelectedCategory(getCategoriesForTransactionType(nextType)[0]);
    }
    setClientErrors((prev) => {
      if (!prev.category) return prev;
      const next = { ...prev };
      delete next.category;
      return next;
    });
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    const errors: Record<string, string> = {};

    if (!isEditing && !selectedAccountId) {
      errors.account_id = "Please select an active account.";
    }

    if (activeCurrency) {
      const amountCheck = parseRecurringAmountToMinor(
        amountInput,
        activeCurrency
      );
      if (!amountCheck.ok) {
        errors.amount = amountCheck.error;
      }
    }

    const startCheck = isEditing
      ? validateRecurringStartDateForUpdate(
          startDate,
          rule.start_date,
          localTodayIso
        )
      : validateRecurringStartDateForCreate(startDate, localTodayIso);

    if (!startCheck.ok) {
      errors.start_date = startCheck.error;
    }

    if (endDate.trim().length > 0 && endDate < startDate) {
      errors.end_date = "End date cannot be earlier than start date.";
    }

    if (Object.keys(errors).length > 0) {
      event.preventDefault();
      setClientErrors(errors);
      return;
    }

    setClientErrors({});
  }

  useEffect(() => {
    if (state.status === "success" && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      onSuccess(
        state.message ??
          (isEditing ? "Recurring rule updated." : "Recurring rule created.")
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

  const fieldErrors: Record<string, string> = {
    ...(state.fieldErrors ?? {}),
    ...clientErrors,
  };

  const canSubmit = isEditing
    ? !isAccountUnavailable
    : activeAccounts.length > 0 && !isAccountUnavailable;

  const isHistoricalUnchanged =
    isEditing && rule.start_date < localTodayIso && startDate === rule.start_date;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recurring-rule-dialog-title"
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
              id="recurring-rule-dialog-title"
              className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
            >
              {isEditing ? "Edit recurring rule" : "New recurring rule"}
            </h2>
            <p className="mt-1 text-[14px] text-[#A7B0BC]">
              {isEditing
                ? "Changes apply to future occurrences only. Existing pending snapshots remain unchanged."
                : "Schedule a recurring income or expense. Due items appear for your confirmation."}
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
                Account unavailable. This recurring rule&apos;s account and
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
          <form
            action={formAction}
            onSubmit={handleFormSubmit}
            noValidate
            className="mt-6 space-y-4"
          >
            {isEditing ? (
              <input type="hidden" name="id" value={rule.id} />
            ) : null}

            {state.status === "error" && state.message ? (
              <div role="alert" className="fin-alert fin-alert-error">
                <span>{state.message}</span>
              </div>
            ) : null}

            <div>
              <label htmlFor="rec-account" className="fin-field-label">
                Account <span className="text-[#F87171]">*</span>
              </label>
              {isEditing ? (
                <>
                  <input
                    id="rec-account"
                    type="text"
                    readOnly
                    disabled
                    value={
                      resolvedAccount
                        ? `${resolvedAccount.name} (${resolvedAccount.currency})${resolvedAccount.archived_at ? " · Archived" : ""}`
                        : "Account unavailable"
                    }
                    aria-describedby="rec-account-locked"
                    className="fin-control"
                  />
                  <p
                    id="rec-account-locked"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    Account cannot be changed after creation.
                  </p>
                </>
              ) : (
                <>
                  <select
                    id="rec-account"
                    name="account_id"
                    value={selectedAccountId}
                    onChange={(event) => {
                      setSelectedAccountId(event.target.value);
                      setClientErrors((prev) => {
                        const next = { ...prev };
                        delete next.account_id;
                        delete next.amount;
                        return next;
                      });
                    }}
                    disabled={isPending || activeAccounts.length === 0}
                    aria-invalid={Boolean(fieldErrors.account_id)}
                    aria-describedby={
                      fieldErrors.account_id ? "rec-account-error" : undefined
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
                  {fieldErrors.account_id ? (
                    <p
                      id="rec-account-error"
                      className="mt-1.5 text-[13px] text-[#F87171]"
                    >
                      {fieldErrors.account_id}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rec-type" className="fin-field-label">
                  Type <span className="text-[#F87171]">*</span>
                </label>
                <select
                  id="rec-type"
                  name="type"
                  value={selectedType}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isTransactionType(next)) {
                      handleTypeChange(next);
                    }
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(fieldErrors.type)}
                  className="fin-control"
                >
                  {TRANSACTION_TYPES.map((txType) => (
                    <option key={txType} value={txType}>
                      {TRANSACTION_TYPE_LABELS[txType]}
                    </option>
                  ))}
                </select>
                {fieldErrors.type ? (
                  <p className="mt-1.5 text-[13px] text-[#F87171]">
                    {fieldErrors.type}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="rec-category" className="fin-field-label">
                  Category <span className="text-[#F87171]">*</span>
                </label>
                <select
                  id="rec-category"
                  name="category"
                  value={selectedCategory}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isTransactionCategory(next)) {
                      setSelectedCategory(next);
                    }
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(fieldErrors.category)}
                  className="fin-control"
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {TRANSACTION_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                {fieldErrors.category ? (
                  <p className="mt-1.5 text-[13px] text-[#F87171]">
                    {fieldErrors.category}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rec-amount" className="fin-field-label">
                  Amount{activeCurrency ? ` (${activeCurrency})` : ""}{" "}
                  <span className="text-[#F87171]">*</span>
                </label>
                <input
                  id="rec-amount"
                  name="amount"
                  type="text"
                  inputMode={minorDigits === 0 ? "numeric" : "decimal"}
                  required
                  value={amountInput}
                  onChange={(event) => {
                    setAmountInput(event.target.value);
                    setClientErrors((prev) => {
                      if (!prev.amount) return prev;
                      const next = { ...prev };
                      delete next.amount;
                      return next;
                    });
                  }}
                  placeholder={
                    activeCurrency
                      ? getCurrencyInputPlaceholder(activeCurrency)
                      : "0.00"
                  }
                  disabled={isPending || !activeCurrency}
                  aria-invalid={Boolean(fieldErrors.amount)}
                  aria-describedby={
                    fieldErrors.amount ? "rec-amount-error" : "rec-amount-hint"
                  }
                  className="fin-control tabular-nums"
                />
                {fieldErrors.amount ? (
                  <p
                    id="rec-amount-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {fieldErrors.amount}
                  </p>
                ) : minorDigits !== null && activeCurrency ? (
                  <p
                    id="rec-amount-hint"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    {minorDigits === 0
                      ? `${activeCurrency} uses whole units (no decimals).`
                      : `${activeCurrency} supports up to ${minorDigits} decimal places.`}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="rec-frequency" className="fin-field-label">
                  Frequency <span className="text-[#F87171]">*</span>
                </label>
                <select
                  id="rec-frequency"
                  name="frequency"
                  value={selectedFrequency}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (isRecurringFrequency(next)) {
                      setSelectedFrequency(next);
                    }
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(fieldErrors.frequency)}
                  className="fin-control"
                >
                  {RECURRING_FREQUENCIES.map((freq) => (
                    <option key={freq} value={freq}>
                      {RECURRING_FREQUENCY_LABELS[freq]}
                    </option>
                  ))}
                </select>
                {fieldErrors.frequency ? (
                  <p className="mt-1.5 text-[13px] text-[#F87171]">
                    {fieldErrors.frequency}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rec-start-date" className="fin-field-label">
                  Start date <span className="text-[#F87171]">*</span>
                </label>
                <input
                  id="rec-start-date"
                  name="start_date"
                  type="date"
                  required
                  min={isEditing ? undefined : localTodayIso}
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setClientErrors((prev) => {
                      const next = { ...prev };
                      delete next.start_date;
                      delete next.end_date;
                      return next;
                    });
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(fieldErrors.start_date)}
                  aria-describedby={
                    fieldErrors.start_date
                      ? "rec-start-error"
                      : "rec-start-hint"
                  }
                  className="fin-control"
                />
                {fieldErrors.start_date ? (
                  <p
                    id="rec-start-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {fieldErrors.start_date}
                  </p>
                ) : (
                  <p
                    id="rec-start-hint"
                    className="mt-1.5 text-[12px] text-[#A7B0BC]"
                  >
                    {isHistoricalUnchanged
                      ? "Existing historical start date preserved. Moving it requires today or later."
                      : "Must be today or a future date."}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="rec-end-date" className="fin-field-label">
                  End date (optional)
                </label>
                <input
                  id="rec-end-date"
                  name="end_date"
                  type="date"
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setClientErrors((prev) => {
                      if (!prev.end_date) return prev;
                      const next = { ...prev };
                      delete next.end_date;
                      return next;
                    });
                  }}
                  disabled={isPending}
                  aria-invalid={Boolean(fieldErrors.end_date)}
                  aria-describedby={
                    fieldErrors.end_date ? "rec-end-error" : undefined
                  }
                  className="fin-control"
                />
                {fieldErrors.end_date ? (
                  <p
                    id="rec-end-error"
                    className="mt-1.5 text-[13px] text-[#F87171]"
                  >
                    {fieldErrors.end_date}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="rec-description" className="fin-field-label">
                Description (optional)
              </label>
              <input
                id="rec-description"
                name="description"
                type="text"
                maxLength={500}
                defaultValue={rule?.description ?? ""}
                placeholder="e.g., Monthly rent, Fiber internet, Salary"
                disabled={isPending}
                aria-invalid={Boolean(fieldErrors.description)}
                className="fin-control"
              />
              {fieldErrors.description ? (
                <p className="mt-1.5 text-[13px] text-[#F87171]">
                  {fieldErrors.description}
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
                    {isEditing ? "Saving…" : "Creating…"}
                  </>
                ) : isEditing ? (
                  "Save changes"
                ) : (
                  "Create recurring rule"
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
