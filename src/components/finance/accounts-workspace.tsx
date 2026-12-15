"use client";

import { useMemo, useState, useTransition } from "react";
import {
  archiveAccountAction,
  deleteAccountAction,
} from "@/app/actions/finance";
import { AccountFormDialog } from "@/components/finance/account-form-dialog";
import { DeleteAccountDialog } from "@/components/finance/delete-account-dialog";
import {
  formatMinorAmount,
  isSupportedCurrency,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  type AccountSummaryData,
  getAccountSummaryPermissions,
} from "@/lib/finance/reporting";
import {
  ACCOUNT_FILTER_LABELS,
  ACCOUNT_FILTERS,
  ACCOUNT_TYPE_LABELS,
  type AccountFilter,
  type FinanceAccountRow,
  isAccountType,
} from "@/lib/validations/finance";

type AccountsWorkspaceProps = {
  accounts: FinanceAccountRow[];
  accountSummaries: Record<string, AccountSummaryData | null>;
  defaultCurrency: SupportedCurrency;
  loadError?: string;
  hideHeader?: boolean;
  createTrigger?: number;
};

type FeedbackBanner = {
  type: "success" | "error";
  message: string;
};

function getAccountTypeBadgeClass(accountType: string): string {
  switch (accountType) {
    case "cash":
      return "fin-badge fin-badge-cash";
    case "bank":
      return "fin-badge fin-badge-bank";
    case "digital_wallet":
      return "fin-badge fin-badge-wallet";
    default:
      return "fin-badge";
  }
}

function getAccountTypeLabel(accountType: string): string {
  return isAccountType(accountType)
    ? ACCOUNT_TYPE_LABELS[accountType]
    : accountType;
}

function formatAmountSafe(
  minorAmount: number | string,
  currency: string
): string {
  if (!isSupportedCurrency(currency)) {
    return `${currency} ${minorAmount}`;
  }
  try {
    return formatMinorAmount(minorAmount, currency);
  } catch {
    return `${currency} —`;
  }
}

function getEmptyStateCopy(
  filter: AccountFilter,
  totalAccounts: number
): { title: string; description: string; showCreateButton: boolean } {
  if (totalAccounts === 0) {
    return {
      title: "No finance accounts yet",
      description:
        "Add a cash, bank, or digital wallet account to start tracking balances and transactions.",
      showCreateButton: true,
    };
  }

  switch (filter) {
    case "cash":
      return {
        title: "No active cash accounts",
        description:
          "Create a cash account to track physical cash alongside your bank and wallet balances.",
        showCreateButton: true,
      };
    case "bank":
      return {
        title: "No active bank accounts",
        description:
          "Add a bank account to keep your checking or savings balances organized.",
        showCreateButton: true,
      };
    case "digital_wallet":
      return {
        title: "No active digital wallets",
        description:
          "Add a digital wallet such as SadaPay, NayaPay, EasyPaisa, or PayPal.",
        showCreateButton: true,
      };
    case "archived":
      return {
        title: "No archived accounts",
        description:
          "Archived accounts appear here while preserving their historical balances and transactions.",
        showCreateButton: false,
      };
    case "active":
    default:
      return {
        title: "All accounts are archived",
        description:
          "Create a new account or restore an archived account from the Archived tab.",
        showCreateButton: true,
      };
  }
}

export function AccountsWorkspace({
  accounts,
  accountSummaries,
  defaultCurrency,
  loadError,
  hideHeader = false,
  createTrigger = 0,
}: AccountsWorkspaceProps) {
  const [activeFilter, setActiveFilter] = useState<AccountFilter>("active");
  const [manualFormState, setManualFormState] = useState<{
    open: boolean;
    editing: FinanceAccountRow | null;
  }>({ open: false, editing: null });
  const [handledCreateTrigger, setHandledCreateTrigger] = useState(0);
  const [accountToDelete, setAccountToDelete] =
    useState<FinanceAccountRow | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [isMutating, startTransition] = useTransition();

  const isExternalCreateOpen = createTrigger > handledCreateTrigger;
  const isFormOpen = manualFormState.open || isExternalCreateOpen;
  const editingAccount = manualFormState.open
    ? manualFormState.editing
    : null;

  const filterCounts = useMemo(() => {
    const counts: Record<AccountFilter, number> = {
      active: 0,
      cash: 0,
      bank: 0,
      digital_wallet: 0,
      archived: 0,
    };

    for (const account of accounts) {
      if (account.archived_at !== null) {
        counts.archived += 1;
        continue;
      }

      counts.active += 1;
      if (account.account_type === "cash") {
        counts.cash += 1;
      } else if (account.account_type === "bank") {
        counts.bank += 1;
      } else if (account.account_type === "digital_wallet") {
        counts.digital_wallet += 1;
      }
    }

    return counts;
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    return accounts.filter((account) => {
      if (activeFilter === "archived") {
        return account.archived_at !== null;
      }

      if (account.archived_at !== null) {
        return false;
      }

      if (activeFilter === "active") {
        return true;
      }

      return account.account_type === activeFilter;
    });
  }, [accounts, activeFilter]);

  function openCreateDialog() {
    setHandledCreateTrigger(createTrigger);
    setManualFormState({ open: true, editing: null });
  }

  function openEditDialog(account: FinanceAccountRow) {
    setHandledCreateTrigger(createTrigger);
    setManualFormState({ open: true, editing: account });
  }

  function closeFormDialog() {
    setHandledCreateTrigger(createTrigger);
    setManualFormState({ open: false, editing: null });
  }

  function handleArchiveToggle(account: FinanceAccountRow) {
    const shouldArchive = account.archived_at === null;
    setBusyAccountId(account.id);
    setFeedback(null);

    startTransition(async () => {
      const result = await archiveAccountAction({
        id: account.id,
        archived: shouldArchive,
      });
      setBusyAccountId(null);

      if (result.status === "error") {
        setFeedback({
          type: "error",
          message:
            result.message ??
            (shouldArchive
              ? "Unable to archive account."
              : "Unable to restore account."),
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          result.message ??
          (shouldArchive ? "Account archived." : "Account restored."),
      });
    });
  }

  function handleConfirmDelete() {
    if (!accountToDelete) return;
    const target = accountToDelete;
    setBusyAccountId(target.id);
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteAccountAction({ id: target.id });
      setBusyAccountId(null);
      setAccountToDelete(null);

      if (result.status === "error") {
        setFeedback({
          type: "error",
          message: result.message ?? "Unable to delete account.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: result.message ?? "Account deleted.",
      });
    });
  }

  const emptyState = getEmptyStateCopy(activeFilter, accounts.length);

  return (
    <section aria-labelledby="accounts-heading" className="fin-section">
      <div className="fin-section-header">
        <div>
          {!hideHeader ? (
            <h1 id="accounts-heading" className="fin-page-title">
              Accounts
            </h1>
          ) : (
            <h2 id="accounts-heading" className="fin-section-title">
              Accounts overview
            </h2>
          )}
          <p className="fin-section-subtitle">
            All-time balances across active and archived accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div role="tablist" aria-label="Filter accounts" className="fin-tabs">
            {ACCOUNT_FILTERS.map((filter) => {
              const isSelected = activeFilter === filter;
              const count = filterCounts[filter];
              return (
                <button
                  key={filter}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveFilter(filter)}
                  className={
                    isSelected ? "fin-tab fin-tab-active" : "fin-tab"
                  }
                >
                  <span>{ACCOUNT_FILTER_LABELS[filter]}</span>
                  <span className="fin-tab-count">{count}</span>
                </button>
              );
            })}
          </div>

          {!hideHeader ? (
            <button
              type="button"
              onClick={openCreateDialog}
              className="fin-btn fin-btn-secondary"
            >
              New Account
            </button>
          ) : null}
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="fin-alert fin-alert-error">
          <span>{loadError}</span>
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
            className="fin-icon-btn"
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

      {filteredAccounts.length === 0 ? (
        <div className="fin-empty">
          <h3 className="text-[15px] font-semibold text-[#F5F7FA]">
            {emptyState.title}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-[14px] text-[#A7B0BC]">
            {emptyState.description}
          </p>
          {emptyState.showCreateButton ? (
            <button
              type="button"
              onClick={openCreateDialog}
              className="fin-btn fin-btn-secondary mt-4"
            >
              New Account
            </button>
          ) : null}
        </div>
      ) : (
        <div className="fin-accounts-grid">
          {filteredAccounts.map((account) => {
            const isArchived = account.archived_at !== null;
            const summary = accountSummaries[account.id] ?? null;
            const {
              transactionCount: txCount,
              isSummaryUnavailable,
              hasTransactions,
              canDelete,
            } = getAccountSummaryPermissions(summary);
            const isRowBusy = isMutating && busyAccountId === account.id;

            return (
              <article
                key={account.id}
                className={
                  isArchived
                    ? "fin-account-card fin-account-card-archived"
                    : "fin-account-card"
                }
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[16px] font-semibold tracking-tight text-[#F5F7FA]">
                        {account.name}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={getAccountTypeBadgeClass(
                            account.account_type
                          )}
                        >
                          {getAccountTypeLabel(account.account_type)}
                        </span>
                        {isArchived ? (
                          <span className="fin-badge fin-badge-archived">
                            Archived
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <span className="fin-badge-currency shrink-0">
                      {account.currency}
                    </span>
                  </div>

                  <div className="mt-5">
                    {summary ? (
                      <>
                        <p className="text-[12px] font-medium uppercase tracking-wider text-[#A7B0BC]">
                          Current balance
                        </p>
                        <p className="fin-balance-value">
                          {formatAmountSafe(
                            summary.currentBalanceMinor,
                            account.currency
                          )}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] text-[#A7B0BC]">
                          <span>
                            Opening:{" "}
                            <span className="font-medium tabular-nums text-[#F5F7FA]">
                              {formatAmountSafe(
                                account.opening_balance_minor,
                                account.currency
                              )}
                            </span>
                          </span>
                          <span className="tabular-nums">
                            {txCount}{" "}
                            {txCount === "1" ? "transaction" : "transactions"}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-[12px] font-medium uppercase tracking-wider text-[#A7B0BC]">
                          Opening balance
                        </p>
                        <p className="fin-balance-value">
                          {formatAmountSafe(
                            account.opening_balance_minor,
                            account.currency
                          )}
                        </p>
                        <p className="fin-text-amber mt-2 text-[13px]">
                          Balance &amp; count unavailable · locked
                        </p>
                      </>
                    )}
                  </div>

                  {isArchived ? (
                    <p className="mt-3 text-[13px] text-[#A7B0BC]">
                      Archived · excluded from new transactions.
                    </p>
                  ) : null}
                </div>

                <div className="mt-5 border-t border-[#20242C] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditDialog(account)}
                      disabled={isRowBusy}
                      className="fin-btn fin-btn-secondary fin-btn-sm"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => handleArchiveToggle(account)}
                      disabled={isRowBusy}
                      className="fin-btn fin-btn-secondary fin-btn-sm"
                    >
                      {isRowBusy
                        ? isArchived
                          ? "Restoring…"
                          : "Archiving…"
                        : isArchived
                          ? "Restore"
                          : "Archive"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setAccountToDelete(account)}
                      disabled={isRowBusy || !canDelete}
                      title={
                        isSummaryUnavailable
                          ? "Transaction count could not be verified. Deletion is temporarily disabled."
                          : hasTransactions
                            ? "Accounts with transactions cannot be deleted. Archive this account instead."
                            : "Delete this empty account"
                      }
                      className={
                        !canDelete
                          ? "fin-btn fin-btn-secondary fin-btn-sm ml-auto"
                          : "fin-btn fin-btn-danger-ghost fin-btn-sm ml-auto"
                      }
                    >
                      Delete
                    </button>
                  </div>

                  {isSummaryUnavailable ? (
                    <p className="fin-text-amber mt-2.5 text-[12px]">
                      Deletion disabled while summaries are unavailable.
                    </p>
                  ) : hasTransactions ? (
                    <p className="mt-2.5 text-[12px] text-[#A7B0BC]">
                      Has transactions — archive instead of deleting.
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isFormOpen ? (
        <AccountFormDialog
          key={editingAccount ? editingAccount.id : "create-account"}
          account={editingAccount}
          accountSummary={
            editingAccount ? (accountSummaries[editingAccount.id] ?? null) : null
          }
          defaultCurrency={defaultCurrency}
          onClose={closeFormDialog}
          onSuccess={(message) => {
            setFeedback({ type: "success", message });
          }}
        />
      ) : null}

      {accountToDelete ? (
        <DeleteAccountDialog
          account={accountToDelete}
          isDeleting={isMutating && busyAccountId === accountToDelete.id}
          onCancel={() => setAccountToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </section>
  );
}
