"use client";

import { useEffect } from "react";
import { isSupportedCurrency } from "@/lib/finance/currency";
import {
  formatRecurringAmount,
  getRecurringFrequencyLabel,
} from "@/lib/finance/recurring";
import {
  type FinanceAccountRow,
  type FinanceRecurringRuleRow,
  isTransactionCategory,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

type DeleteRecurringRuleDialogProps = {
  rule: FinanceRecurringRuleRow;
  account: FinanceAccountRow | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteRecurringRuleDialog({
  rule,
  account,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteRecurringRuleDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onCancel]);

  const categoryLabel = isTransactionCategory(rule.category)
    ? TRANSACTION_CATEGORY_LABELS[rule.category]
    : rule.category;
  const frequencyLabel = getRecurringFrequencyLabel(rule.frequency);
  const title =
    rule.description && rule.description.trim().length > 0
      ? rule.description.trim()
      : `${categoryLabel} · ${frequencyLabel}`;

  const formattedAmount =
    account && isSupportedCurrency(account.currency)
      ? formatRecurringAmount(rule.amount_minor, account.currency)
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-recurring-rule-title"
      aria-describedby="delete-recurring-rule-description"
      className="fin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="fin-modal-panel fin-modal-panel-sm">
        <h2
          id="delete-recurring-rule-title"
          className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
        >
          Delete recurring rule?
        </h2>

        <div
          id="delete-recurring-rule-description"
          className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-[#A7B0BC]"
        >
          <p>
            Are you sure you want to delete{" "}
            <span className="font-semibold text-[#F5F7FA]">{title}</span>
            {formattedAmount ? ` (${formattedAmount})` : ""}?
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[13px] text-[#A7B0BC]">
            <li>
              Deletes this recurring rule and its occurrence history.
            </li>
            <li>
              Removes any pending occurrences waiting for confirmation.
            </li>
            <li>
              Does <span className="font-semibold text-[#F5F7FA]">not</span>{" "}
              delete already-confirmed transactions from your ledger.
            </li>
          </ul>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="fin-btn fin-btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="fin-btn fin-btn-danger-solid"
          >
            {isDeleting ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                />
                Deleting…
              </>
            ) : (
              "Delete recurring rule"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
