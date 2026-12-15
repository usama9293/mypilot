"use client";

import { useState, useTransition } from "react";
import {
  confirmRecurringOccurrenceAction,
  skipRecurringOccurrenceAction,
} from "@/app/actions/finance";
import { isSupportedCurrency } from "@/lib/finance/currency";
import { formatRecurringAmount } from "@/lib/finance/recurring";
import {
  type FinanceAccountRow,
  type FinanceRecurringOccurrenceRow,
  isTransactionCategory,
  isTransactionType,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/validations/finance";

export type RecurringFeedback = {
  type: "success" | "error";
  message: string;
};

type PendingOccurrencesSectionProps = {
  occurrences: FinanceRecurringOccurrenceRow[];
  accountsById: ReadonlyMap<string, FinanceAccountRow>;
  loadError?: string;
  onFeedback: (feedback: RecurringFeedback) => void;
};

function formatIsoCalendarDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex, day)));
}

export function PendingOccurrencesSection({
  occurrences,
  accountsById,
  loadError,
  onFeedback,
}: PendingOccurrencesSectionProps) {
  const [busyOccurrenceId, setBusyOccurrenceId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"confirm" | "skip" | null>(null);
  const [, startTransition] = useTransition();

  function handleConfirm(occurrence: FinanceRecurringOccurrenceRow) {
    if (busyOccurrenceId !== null) return;
    setBusyOccurrenceId(occurrence.id);
    setBusyAction("confirm");

    startTransition(async () => {
      const result = await confirmRecurringOccurrenceAction({
        id: occurrence.id,
      });
      setBusyOccurrenceId(null);
      setBusyAction(null);

      if (result.status === "error") {
        onFeedback({
          type: "error",
          message:
            result.message ??
            "Unable to confirm recurring transaction. Please try again.",
        });
        return;
      }

      onFeedback({
        type: "success",
        message:
          "Transaction confirmed and added to your ledger. If another overdue cycle is eligible, it will appear after sync.",
      });
    });
  }

  function handleSkip(occurrence: FinanceRecurringOccurrenceRow) {
    if (busyOccurrenceId !== null) return;
    setBusyOccurrenceId(occurrence.id);
    setBusyAction("skip");

    startTransition(async () => {
      const result = await skipRecurringOccurrenceAction({
        id: occurrence.id,
      });
      setBusyOccurrenceId(null);
      setBusyAction(null);

      if (result.status === "error") {
        onFeedback({
          type: "error",
          message:
            result.message ??
            "Unable to skip pending occurrence. Please try again.",
        });
        return;
      }

      onFeedback({
        type: "success",
        message: result.message ?? "Pending occurrence skipped.",
      });
    });
  }

  const hasPending = occurrences.length > 0;

  return (
    <section
      aria-labelledby="pending-occurrences-heading"
      className="fin-section"
    >
      <div className="fin-section-header">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id="pending-occurrences-heading"
            className="fin-section-title"
          >
            Pending confirmations
          </h2>
          <span
            className={
              hasPending ? "fin-badge fin-badge-archived" : "fin-badge"
            }
          >
            {occurrences.length} pending
          </span>
        </div>
        <p className="fin-section-subtitle">
          Due recurring items wait here until you confirm them into your ledger
          or skip them.
        </p>
      </div>

      {loadError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          <span>{loadError}</span>
        </div>
      ) : !hasPending ? (
        <div className="fin-card flex items-center gap-3 p-5 sm:p-6">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 text-[#34D399]"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-5 w-5"
            >
              <path
                fillRule="evenodd"
                d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                clipRule="evenodd"
              />
            </svg>
          </span>
          <p className="text-[14px] font-medium text-[#F5F7FA]">
            All caught up — no pending recurring transactions to confirm.
          </p>
        </div>
      ) : (
        <div className="fin-card overflow-hidden border-[#F59E0B]/35">
          <div className="fin-ledger-list">
            {occurrences.map((occ) => {
              const account = accountsById.get(occ.account_id) ?? null;
              const hasValidCurrency =
                account !== null && isSupportedCurrency(account.currency);
              const isAccountUnavailable = !account || !hasValidCurrency;
              const isAccountArchived =
                account !== null && account.archived_at !== null;
              const isRowBusy = busyOccurrenceId === occ.id;
              const isAnyBusy = busyOccurrenceId !== null;

              const typeLabel = isTransactionType(occ.type)
                ? TRANSACTION_TYPE_LABELS[occ.type]
                : occ.type;
              const categoryLabel = isTransactionCategory(occ.category)
                ? TRANSACTION_CATEGORY_LABELS[occ.category]
                : occ.category;
              const isIncome = occ.type === "income";
              const title =
                occ.description && occ.description.trim().length > 0
                  ? occ.description.trim()
                  : `${categoryLabel} (${typeLabel})`;

              const formattedAmount = hasValidCurrency
                ? formatRecurringAmount(occ.amount_minor, account.currency)
                : "Amount unavailable";

              const confirmDisabledReason = isAccountUnavailable
                ? "Account details unavailable — refresh to confirm"
                : isAccountArchived
                  ? "Restore this archived account to confirm, or skip this occurrence"
                  : undefined;

              return (
                <div key={occ.id} className="fin-ledger-row">
                  <div className="fin-ledger-left">
                    <div
                      aria-hidden="true"
                      className={
                        isIncome
                          ? "fin-tx-icon fin-tx-icon-income"
                          : "fin-tx-icon fin-tx-icon-expense"
                      }
                    >
                      {isIncome ? (
                        <svg
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="h-4 w-4"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 17a.75.75 0 0 1-.75-.75V5.612L5.29 9.77a.75.75 0 0 1-1.08-1.04l5.25-5.5a.75.75 0 0 1 1.08 0l5.25 5.5a.75.75 0 1 1-1.08 1.04l-3.96-4.158V16.25A.75.75 0 0 1 10 17Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="h-4 w-4"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 3a.75.75 0 0 1 .75.75v10.638l3.96-4.158a.75.75 0 1 1 1.08 1.04l-5.25 5.5a.75.75 0 0 1-1.08 0l-5.25-5.5a.75.75 0 1 1 1.08-1.04l3.96 4.158V3.75A.75.75 0 0 1 10 3Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[15px] font-semibold text-[#F5F7FA]">
                          {title}
                        </p>
                        <span
                          className={
                            isIncome
                              ? "fin-badge fin-badge-income"
                              : "fin-badge fin-badge-expense"
                          }
                        >
                          {typeLabel}
                        </span>
                        <span className="fin-badge">{categoryLabel}</span>
                        {isAccountArchived ? (
                          <span className="fin-badge fin-badge-archived">
                            Account archived
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#A7B0BC]">
                        <span>
                          Due{" "}
                          <span className="font-medium text-[#F5F7FA]">
                            {formatIsoCalendarDate(occ.scheduled_date)}
                          </span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {account
                            ? `${account.name} (${account.currency})`
                            : "Account unavailable"}
                        </span>
                      </div>

                      {isAccountArchived ? (
                        <p className="text-[12px] text-[#FBBF24]">
                          Restore this account on Finance Overview to confirm,
                          or skip this pending occurrence.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="fin-ledger-right flex-wrap">
                    <p
                      className={`fin-tx-amount ${
                        isAccountUnavailable
                          ? "text-[#A7B0BC]"
                          : isIncome
                            ? "fin-text-income"
                            : "fin-text-expense"
                      }`}
                    >
                      {!isAccountUnavailable && isIncome ? "+" : ""}
                      {!isAccountUnavailable && !isIncome ? "-" : ""}
                      {formattedAmount}
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSkip(occ)}
                        disabled={isAnyBusy}
                        aria-label={`Skip ${title} scheduled for ${occ.scheduled_date}`}
                        className="fin-btn fin-btn-secondary fin-btn-sm"
                      >
                        {isRowBusy && busyAction === "skip" ? (
                          <>
                            <span
                              aria-hidden="true"
                              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                            />
                            Skipping…
                          </>
                        ) : (
                          "Skip"
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleConfirm(occ)}
                        disabled={
                          isAnyBusy || isAccountUnavailable || isAccountArchived
                        }
                        title={confirmDisabledReason}
                        aria-label={`Confirm ${title} scheduled for ${occ.scheduled_date}`}
                        className="fin-btn fin-btn-primary fin-btn-sm"
                      >
                        {isRowBusy && busyAction === "confirm" ? (
                          <>
                            <span
                              aria-hidden="true"
                              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                            />
                            Confirming…
                          </>
                        ) : (
                          "Confirm"
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
