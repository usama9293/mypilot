"use client";

import { useEffect } from "react";
import { formatMinorAmount, isSupportedCurrency } from "@/lib/finance/currency";
import { formatMonthLabel } from "@/lib/finance/reporting";
import {
  type FinanceBudgetRow,
  isTransactionCategory,
  TRANSACTION_CATEGORY_LABELS,
} from "@/lib/validations/finance";

type DeleteBudgetDialogProps = {
  budget: FinanceBudgetRow;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteBudgetDialog({
  budget,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteBudgetDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onCancel]);

  const categoryLabel = isTransactionCategory(budget.category)
    ? TRANSACTION_CATEGORY_LABELS[budget.category]
    : budget.category;

  const formattedLimit = (() => {
    if (!isSupportedCurrency(budget.currency)) return null;
    try {
      return formatMinorAmount(budget.amount_minor, budget.currency);
    } catch {
      return null;
    }
  })();

  const monthLabel = formatMonthLabel(budget.budget_month.slice(0, 7));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-budget-title"
      aria-describedby="delete-budget-description"
      className="fin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="fin-modal-panel fin-modal-panel-sm">
        <h2
          id="delete-budget-title"
          className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
        >
          Delete budget?
        </h2>
        <p
          id="delete-budget-description"
          className="mt-2 text-[14px] leading-relaxed text-[#A7B0BC]"
        >
          Are you sure you want to delete the{" "}
          <span className="font-semibold text-[#F5F7FA]">{categoryLabel}</span>{" "}
          budget{formattedLimit ? ` (${formattedLimit})` : ""} for{" "}
          <span className="font-semibold text-[#F5F7FA]">{monthLabel}</span>?
          Your recorded transactions will not be affected.
        </p>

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
              "Delete budget"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
