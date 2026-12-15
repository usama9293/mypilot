"use client";

import { useEffect } from "react";
import {
  formatMinorAmount,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  type FinanceTransactionRow,
  isTransactionCategory,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

type DeleteTransactionDialogProps = {
  transaction: FinanceTransactionRow;
  accountName: string | null;
  currency: SupportedCurrency | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteTransactionDialog({
  transaction,
  accountName,
  currency,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteTransactionDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onCancel]);

  const isAccountUnavailable = !accountName || !currency;

  const formattedAmount = (() => {
    if (!currency) return null;
    try {
      return formatMinorAmount(transaction.amount_minor, currency);
    } catch {
      return null;
    }
  })();

  const categoryLabel = isTransactionCategory(transaction.category)
    ? TRANSACTION_CATEGORY_LABELS[transaction.category]
    : transaction.category;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-tx-title"
      aria-describedby="delete-tx-description"
      className="fin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="fin-modal-panel fin-modal-panel-sm">
        <h2
          id="delete-tx-title"
          className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
        >
          Delete transaction?
        </h2>

        {isAccountUnavailable || !formattedAmount ? (
          <p
            id="delete-tx-description"
            className="mt-2 text-[14px] leading-relaxed text-[#FDE68A]"
          >
            Account unavailable. This transaction&apos;s account and currency
            could not be verified, so deletion is disabled until account details
            are reloaded.
          </p>
        ) : (
          <p
            id="delete-tx-description"
            className="mt-2 text-[14px] leading-relaxed text-[#A7B0BC]"
          >
            Are you sure you want to permanently delete this{" "}
            <span className="font-semibold text-[#F5F7FA]">
              {formattedAmount}
            </span>{" "}
            {categoryLabel.toLowerCase()} {transaction.type} on{" "}
            <span className="font-semibold text-[#F5F7FA]">{accountName}</span>{" "}
            ({transaction.transaction_date})? This action cannot be undone.
          </p>
        )}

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
            disabled={isDeleting || isAccountUnavailable || !formattedAmount}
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
              "Delete transaction"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
