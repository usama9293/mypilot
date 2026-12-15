"use client";

import { useEffect } from "react";
import type { FinanceAccountRow } from "@/lib/validations/finance";

type DeleteAccountDialogProps = {
  account: FinanceAccountRow;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteAccountDialog({
  account,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteAccountDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDeleting, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
      aria-describedby="delete-account-description"
      className="fin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="fin-modal-panel fin-modal-panel-sm">
        <h2
          id="delete-account-title"
          className="text-[20px] font-semibold tracking-tight text-[#F5F7FA]"
        >
          Delete account?
        </h2>
        <p
          id="delete-account-description"
          className="mt-2 text-[14px] leading-relaxed text-[#A7B0BC]"
        >
          Are you sure you want to permanently delete{" "}
          <span className="font-semibold text-[#F5F7FA]">
            &ldquo;{account.name}&rdquo;
          </span>
          ? This action cannot be undone.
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
              "Delete account"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
