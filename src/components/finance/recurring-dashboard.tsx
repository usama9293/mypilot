"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { deleteRecurringRuleAction } from "@/app/actions/finance";
import { DeleteRecurringRuleDialog } from "@/components/finance/delete-recurring-rule-dialog";
import {
  PendingOccurrencesSection,
  type RecurringFeedback,
} from "@/components/finance/pending-occurrences-section";
import { RecurringRuleFormDialog } from "@/components/finance/recurring-rule-form-dialog";
import { RecurringRulesSection } from "@/components/finance/recurring-rules-section";
import type {
  FinanceAccountRow,
  FinanceRecurringOccurrenceRow,
  FinanceRecurringRuleRow,
} from "@/lib/validations/finance";

export type RecurringDashboardProps = {
  accounts: FinanceAccountRow[];
  rules: FinanceRecurringRuleRow[];
  pendingOccurrences: FinanceRecurringOccurrenceRow[];
  localTodayIso: string;
  syncWarning?: string;
  accountsLoadError?: string;
  rulesLoadError?: string;
  occurrencesLoadError?: string;
};

export function RecurringDashboard({
  accounts,
  rules,
  pendingOccurrences,
  localTodayIso,
  syncWarning,
  accountsLoadError,
  rulesLoadError,
  occurrencesLoadError,
}: RecurringDashboardProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRule, setEditingRule] =
    useState<FinanceRecurringRuleRow | null>(null);
  const [ruleToDelete, setRuleToDelete] =
    useState<FinanceRecurringRuleRow | null>(null);
  const [feedback, setFeedback] = useState<RecurringFeedback | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  const accountsById = useMemo(() => {
    const map = new Map<string, FinanceAccountRow>();
    for (const account of accounts) {
      map.set(account.id, account);
    }
    return map;
  }, [accounts]);

  const hasActiveAccounts = useMemo(
    () => accounts.some((account) => account.archived_at === null),
    [accounts]
  );

  const pendingRuleIds = useMemo(() => {
    const set = new Set<string>();
    for (const occ of pendingOccurrences) {
      set.add(occ.rule_id);
    }
    return set;
  }, [pendingOccurrences]);

  function openCreateDialog() {
    setEditingRule(null);
    setFeedback(null);
    setIsFormOpen(true);
  }

  function openEditDialog(rule: FinanceRecurringRuleRow) {
    setEditingRule(rule);
    setFeedback(null);
    setIsFormOpen(true);
  }

  function handleConfirmDelete() {
    if (!ruleToDelete || isDeleting) return;
    const target = ruleToDelete;
    setFeedback(null);

    startDeleteTransition(async () => {
      const result = await deleteRecurringRuleAction({ id: target.id });
      setRuleToDelete(null);

      if (result.status === "error") {
        setFeedback({
          type: "error",
          message:
            result.message ??
            "Unable to delete recurring rule. Please try again.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          result.message ??
          "Recurring rule deleted. Previously confirmed transactions remain in your ledger.",
      });
    });
  }

  const pendingCount = pendingOccurrences.length;

  return (
    <div className="fin-stack">
      <header className="fin-page-header">
        <div>
          <p className="fin-eyebrow">Personal Finance</p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="fin-page-title">Recurring Transactions</h1>
            {pendingCount > 0 ? (
              <span className="fin-badge fin-badge-archived">
                {pendingCount} pending confirmation
                {pendingCount === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
          <p className="fin-page-subtitle">
            Automate recurring schedules and confirm due income and expenses
            before they enter your ledger.
          </p>

          <nav aria-label="Finance views" className="fin-subnav mt-3">
            <Link href="/finance" className="fin-subnav-link">
              Overview
            </Link>
            <Link
              href="/finance/recurring"
              aria-current="page"
              className="fin-subnav-link fin-subnav-link-active"
            >
              Recurring
            </Link>
            <Link href="/finance/analytics" className="fin-subnav-link">
              Analytics
            </Link>
          </nav>
        </div>

        <div className="fin-header-actions">
          <button
            type="button"
            onClick={openCreateDialog}
            disabled={!hasActiveAccounts}
            title={
              hasActiveAccounts
                ? "Create a new recurring income or expense rule"
                : "Create or restore an active account before adding recurring rules"
            }
            className="fin-btn fin-btn-primary"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
            </svg>
            New Recurring Rule
          </button>
        </div>
      </header>

      {syncWarning ? (
        <div role="alert" className="fin-alert fin-alert-warning">
          <span>{syncWarning}</span>
        </div>
      ) : null}

      {accountsLoadError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          <span>{accountsLoadError}</span>
        </div>
      ) : null}

      {!accountsLoadError && !hasActiveAccounts ? (
        <div role="status" className="fin-alert fin-alert-warning">
          <span>
            No active accounts available. Create or restore an active account on
            Finance Overview before adding recurring rules.
          </span>
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "fin-alert fin-alert-error"
              : "fin-alert fin-alert-success"
          }
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="fin-icon-btn shrink-0"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
      ) : null}

      <PendingOccurrencesSection
        occurrences={pendingOccurrences}
        accountsById={accountsById}
        loadError={occurrencesLoadError}
        onFeedback={setFeedback}
      />

      <RecurringRulesSection
        rules={rules}
        pendingRuleIds={pendingRuleIds}
        accountsById={accountsById}
        localTodayIso={localTodayIso}
        loadError={rulesLoadError}
        canCreate={hasActiveAccounts}
        onCreate={openCreateDialog}
        onEdit={openEditDialog}
        onDelete={(rule) => {
          setFeedback(null);
          setRuleToDelete(rule);
        }}
        onFeedback={setFeedback}
      />

      {isFormOpen ? (
        <RecurringRuleFormDialog
          key={editingRule ? editingRule.id : "new-recurring-rule"}
          rule={editingRule}
          accounts={accounts}
          localTodayIso={localTodayIso}
          onClose={() => {
            setIsFormOpen(false);
            setEditingRule(null);
          }}
          onSuccess={(message) => {
            setFeedback({ type: "success", message });
          }}
        />
      ) : null}

      {ruleToDelete ? (
        <DeleteRecurringRuleDialog
          rule={ruleToDelete}
          account={accountsById.get(ruleToDelete.account_id) ?? null}
          isDeleting={isDeleting}
          onCancel={() => setRuleToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </div>
  );
}
