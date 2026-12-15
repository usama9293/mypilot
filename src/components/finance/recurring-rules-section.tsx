"use client";

import { useMemo, useState, useTransition } from "react";
import { toggleRecurringRulePauseAction } from "@/app/actions/finance";
import type { RecurringFeedback } from "@/components/finance/pending-occurrences-section";
import { isSupportedCurrency } from "@/lib/finance/currency";
import {
  classifyRecurringRuleStatus,
  formatRecurringAmount,
  getRecurringFrequencyLabel,
  getRecurringRuleStatusMeta,
  type RecurringRuleStatus,
} from "@/lib/finance/recurring";
import {
  type FinanceAccountRow,
  type FinanceRecurringRuleRow,
  isTransactionCategory,
  isTransactionType,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/validations/finance";

type RuleFilterKey = "all" | "active" | "paused" | "ended";

const RULE_FILTER_OPTIONS: { key: RuleFilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
  { key: "ended", label: "Ended" },
];

type RecurringRulesSectionProps = {
  rules: FinanceRecurringRuleRow[];
  pendingRuleIds: ReadonlySet<string>;
  accountsById: ReadonlyMap<string, FinanceAccountRow>;
  localTodayIso: string;
  loadError?: string;
  canCreate: boolean;
  onCreate: () => void;
  onEdit: (rule: FinanceRecurringRuleRow) => void;
  onDelete: (rule: FinanceRecurringRuleRow) => void;
  onFeedback: (feedback: RecurringFeedback) => void;
};

type ClassifiedRule = {
  rule: FinanceRecurringRuleRow;
  account: FinanceAccountRow | null;
  status: RecurringRuleStatus;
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

export function RecurringRulesSection({
  rules,
  pendingRuleIds,
  accountsById,
  localTodayIso,
  loadError,
  canCreate,
  onCreate,
  onEdit,
  onDelete,
  onFeedback,
}: RecurringRulesSectionProps) {
  const [activeFilter, setActiveFilter] = useState<RuleFilterKey>("all");
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const classifiedRules = useMemo<ClassifiedRule[]>(
    () =>
      rules.map((rule) => {
        const account = accountsById.get(rule.account_id) ?? null;
        const status = classifyRecurringRuleStatus({
          rule,
          account,
          localTodayIso,
        });
        return { rule, account, status };
      }),
    [rules, accountsById, localTodayIso]
  );

  const filterCounts = useMemo<Record<RuleFilterKey, number>>(() => {
    const counts: Record<RuleFilterKey, number> = {
      all: classifiedRules.length,
      active: 0,
      paused: 0,
      ended: 0,
    };
    for (const item of classifiedRules) {
      if (item.status === "active") counts.active += 1;
      else if (item.status === "paused") counts.paused += 1;
      else if (item.status === "ended") counts.ended += 1;
    }
    return counts;
  }, [classifiedRules]);

  const filteredRules = useMemo(() => {
    if (activeFilter === "all") return classifiedRules;
    return classifiedRules.filter((item) => item.status === activeFilter);
  }, [classifiedRules, activeFilter]);

  function handleTogglePause(rule: FinanceRecurringRuleRow) {
    if (busyRuleId !== null) return;
    const nextPaused = !rule.is_paused;
    setBusyRuleId(rule.id);

    startTransition(async () => {
      const result = await toggleRecurringRulePauseAction({
        id: rule.id,
        is_paused: nextPaused,
      });
      setBusyRuleId(null);

      if (result.status === "error") {
        onFeedback({
          type: "error",
          message:
            result.message ??
            "Unable to update recurring rule status. Please try again.",
        });
        return;
      }

      onFeedback({
        type: "success",
        message:
          result.message ??
          (nextPaused ? "Recurring rule paused." : "Recurring rule resumed."),
      });
    });
  }

  return (
    <section aria-labelledby="recurring-rules-heading" className="fin-section">
      <div className="fin-section-header">
        <div>
          <h2 id="recurring-rules-heading" className="fin-section-title">
            Recurring rules
          </h2>
          <p className="fin-section-subtitle">
            Manage scheduled income and expenses. Editing a rule updates future
            cycles only.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter recurring rules by status"
          className="fin-tabs"
        >
          {RULE_FILTER_OPTIONS.map((opt) => {
            const isActive = activeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(opt.key)}
                className={isActive ? "fin-tab fin-tab-active" : "fin-tab"}
              >
                <span>{opt.label}</span>
                <span className="fin-tab-count">{filterCounts[opt.key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          <span>{loadError}</span>
        </div>
      ) : classifiedRules.length === 0 ? (
        <div className="fin-empty space-y-3">
          <p className="text-[16px] font-semibold text-[#F5F7FA]">
            No recurring rules yet
          </p>
          <p className="mx-auto max-w-md text-[14px] text-[#A7B0BC]">
            Create schedules for monthly salary, rent, subscriptions, or weekly
            groceries so MyPilot surfaces them for confirmation when due.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onCreate}
              disabled={!canCreate}
              title={
                canCreate
                  ? "Create your first recurring rule"
                  : "Create or restore an active account before adding recurring rules"
              }
              className="fin-btn fin-btn-primary"
            >
              New Recurring Rule
            </button>
          </div>
        </div>
      ) : filteredRules.length === 0 ? (
        <div className="fin-empty">
          <p className="text-[15px] font-medium text-[#F5F7FA]">
            No {activeFilter} recurring rules
          </p>
          <p className="mt-1 text-[14px] text-[#A7B0BC]">
            Switch filters to inspect your other recurring schedules.
          </p>
        </div>
      ) : (
        <div className="fin-card overflow-hidden">
          <div className="fin-ledger-list">
            {filteredRules.map(({ rule, account, status }) => {
              const statusMeta = getRecurringRuleStatusMeta(status);
              const frequencyLabel = getRecurringFrequencyLabel(rule.frequency);
              const typeLabel = isTransactionType(rule.type)
                ? TRANSACTION_TYPE_LABELS[rule.type]
                : rule.type;
              const categoryLabel = isTransactionCategory(rule.category)
                ? TRANSACTION_CATEGORY_LABELS[rule.category]
                : rule.category;
              const isIncome = rule.type === "income";
              const title =
                rule.description && rule.description.trim().length > 0
                  ? rule.description.trim()
                  : `${categoryLabel} · ${frequencyLabel}`;

              const hasValidCurrency =
                account !== null && isSupportedCurrency(account.currency);
              const isAccountUnavailable = !account || !hasValidCurrency;
              const formattedAmount = hasValidCurrency
                ? formatRecurringAmount(rule.amount_minor, account.currency)
                : "Amount unavailable";

              const isRowBusy = busyRuleId === rule.id;
              const isAnyBusy = busyRuleId !== null;
              const hasPendingForRule = pendingRuleIds.has(rule.id);

              return (
                <div key={rule.id} className="fin-ledger-row">
                  <div className="fin-ledger-left">
                    <div
                      aria-hidden="true"
                      className={
                        isIncome
                          ? "fin-tx-icon fin-tx-icon-income"
                          : "fin-tx-icon fin-tx-icon-expense"
                      }
                    >
                      <svg
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        className="h-4 w-4"
                      >
                        <path
                          fillRule="evenodd"
                          d="M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[15px] font-semibold text-[#F5F7FA]">
                          {title}
                        </p>
                        <span className={statusMeta.badgeClass}>
                          {statusMeta.label}
                        </span>
                        <span className="fin-badge">{frequencyLabel}</span>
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
                        {hasPendingForRule ? (
                          <span className="fin-badge fin-badge-archived">
                            1 pending
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#A7B0BC]">
                        <span>
                          {account
                            ? `${account.name} (${account.currency})`
                            : "Account unavailable"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {status === "ended"
                            ? `Ended ${rule.end_date ? formatIsoCalendarDate(rule.end_date) : ""}`
                            : `Next due ${formatIsoCalendarDate(rule.next_due_date)}`}
                        </span>
                        {rule.end_date && status !== "ended" ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Ends {formatIsoCalendarDate(rule.end_date)}
                            </span>
                          </>
                        ) : null}
                      </div>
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

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePause(rule)}
                        disabled={isAnyBusy}
                        aria-label={
                          rule.is_paused
                            ? `Resume recurring rule ${title}`
                            : `Pause recurring rule ${title}`
                        }
                        className="fin-btn fin-btn-secondary fin-btn-sm"
                      >
                        {isRowBusy
                          ? rule.is_paused
                            ? "Resuming…"
                            : "Pausing…"
                          : rule.is_paused
                            ? "Resume"
                            : "Pause"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEdit(rule)}
                        disabled={isAnyBusy || isAccountUnavailable}
                        title={
                          isAccountUnavailable
                            ? "Account details unavailable — refresh to edit"
                            : "Edit recurring rule"
                        }
                        aria-label={`Edit recurring rule ${title}`}
                        className="fin-btn fin-btn-secondary fin-btn-sm"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(rule)}
                        disabled={isAnyBusy}
                        aria-label={`Delete recurring rule ${title}`}
                        className="fin-btn fin-btn-danger-ghost fin-btn-sm"
                      >
                        Delete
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
