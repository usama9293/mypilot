"use client";

import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { deleteTransactionAction } from "@/app/actions/finance";
import { DeleteTransactionDialog } from "@/components/finance/delete-transaction-dialog";
import { MonthlySummary } from "@/components/finance/monthly-summary";
import { TransactionFormDialog } from "@/components/finance/transaction-form-dialog";
import {
  formatMinorAmount,
  isSupportedCurrency,
  type SupportedCurrency,
} from "@/lib/finance/currency";
import {
  formatMonthLabel,
  type MonthlyCategoryTotalData,
  type MonthlyCurrencyTotalData,
} from "@/lib/finance/reporting";
import {
  ALL_TRANSACTION_CATEGORIES,
  FINANCE_TRANSACTIONS_PAGE_SIZE,
  type FinanceAccountRow,
  type FinanceLedgerFilters,
  type FinanceTransactionRow,
  getCategoriesForTransactionType,
  isCategoryValidForType,
  isTransactionCategory,
  isTransactionType,
  TRANSACTION_CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  TRANSACTION_TYPES,
  type TransactionCategory,
  type TransactionType,
} from "@/lib/validations/finance";

type TransactionsWorkspaceProps = {
  accounts: FinanceAccountRow[];
  transactions: FinanceTransactionRow[];
  totalFilteredCount: number;
  filters: FinanceLedgerFilters;
  defaultDateIso: string;
  currencyTotals: MonthlyCurrencyTotalData[];
  categoryTotals: MonthlyCategoryTotalData[];
  currencySummaryError?: string;
  categorySummaryError?: string;
  ledgerError?: string;
  hideHeader?: boolean;
  createTrigger?: number;
};

type FeedbackBanner = {
  type: "success" | "error";
  message: string;
};

function formatSignedTransactionAmount(
  amountMinor: number,
  type: string,
  currency: SupportedCurrency
): string {
  try {
    const formatted = formatMinorAmount(amountMinor, currency);
    return type === "income" ? `+${formatted}` : `-${formatted}`;
  } catch {
    return "Amount unavailable";
  }
}

function getCategoryLabel(category: string): string {
  return isTransactionCategory(category)
    ? TRANSACTION_CATEGORY_LABELS[category]
    : category;
}

function getTransactionTypeBadge(type: string): {
  label: string;
  className: string;
} {
  if (type === "income") {
    return {
      label: TRANSACTION_TYPE_LABELS.income,
      className: "fin-badge fin-badge-income",
    };
  }
  if (type === "expense") {
    return {
      label: TRANSACTION_TYPE_LABELS.expense,
      className: "fin-badge fin-badge-expense",
    };
  }
  // Future-ready styling slot for transfers when implemented
  return {
    label: type,
    className: "fin-badge",
  };
}

function CategoryBadgeIcon({
  category,
  type,
}: {
  category: string;
  type: string;
}) {
  const isIncome = type === "income";

  let path =
    "M3.75 4.5a.75.75 0 0 0-.75.75v9.5c0 .414.336.75.75.75h12.5a.75.75 0 0 0 .75-.75v-9.5a.75.75 0 0 0-.75-.75H3.75Zm6.25 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z";

  switch (category) {
    case "salary":
      path =
        "M10 2.5a.75.75 0 0 1 .75.75v1.055a3.75 3.75 0 0 1 2.41 1.24.75.75 0 1 1-1.12.998 2.25 2.25 0 0 0-1.69-.793h-.7c-.966 0-1.65.53-1.65 1.25 0 .64.525 1.074 1.71 1.32l.66.137c1.73.36 2.88 1.2 2.88 2.793 0 1.38-1.01 2.494-2.5 2.752v1.048a.75.75 0 0 1-1.5 0v-1.047a3.94 3.94 0 0 1-2.668-1.423.75.75 0 0 1 1.158-.955c.464.562 1.132.925 1.885.925h.65c1.05 0 1.725-.558 1.725-1.3 0-.69-.54-1.12-1.855-1.394l-.658-.137C7.684 9.29 6.5 8.47 6.5 7c0-1.352 1.023-2.444 2.5-2.697V3.25A.75.75 0 0 1 10 2.5Z";
      break;
    case "food":
      path =
        "M6.5 2.75a.75.75 0 0 0-1.5 0v3.5a2 2 0 0 0 1.25 1.853V17a.75.75 0 0 0 1.5 0V8.103A2 2 0 0 0 9 6.25v-3.5a.75.75 0 0 0-1.5 0v2.5h-.5v-2.5Zm6.25-.5a.75.75 0 0 0-.75.75v6.5c0 .69.56 1.25 1.25 1.25h.25V17a.75.75 0 0 0 1.5 0V3a.75.75 0 0 0-.75-.75h-1.5Z";
      break;
    case "transport":
      path =
        "M4.5 5.25A2.25 2.25 0 0 1 6.75 3h6.5a2.25 2.25 0 0 1 2.25 2.25v6.5a2.25 2.25 0 0 1-1.25 2.018V15.5a.75.75 0 0 1-1.5 0V14H7.25v1.5a.75.75 0 0 1-1.5 0v-1.732A2.25 2.25 0 0 1 4.5 11.75v-6.5Zm2.25-.75a.75.75 0 0 0-.75.75V9h8V5.25a.75.75 0 0 0-.75-.75h-6.5ZM7 11.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm6.75-.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z";
      break;
    case "shopping":
      path =
        "M6.5 6V5a3.5 3.5 0 1 1 7 0v1h1.75a.75.75 0 0 1 .748.698l.65 9.5A1.75 1.75 0 0 1 14.902 18H5.098a1.75 1.75 0 0 1-1.746-1.802l.65-9.5A.75.75 0 0 1 4.75 6H6.5Zm1.5 0h4V5a2 2 0 1 0-4 0v1Z";
      break;
    case "bills":
      path =
        "M5.25 2.75A1.75 1.75 0 0 0 3.5 4.5v12.25a.75.75 0 0 0 1.186.61L6.75 15.88l2.064 1.48a.75.75 0 0 0 .872 0L11.75 15.88l2.064 1.48A.75.75 0 0 0 15 16.75V4.5a1.75 1.75 0 0 0-1.75-1.75h-8ZM6.75 6.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Zm0 3.5a.75.75 0 0 0 0 1.5h4.5a.75.75 0 0 0 0-1.5h-4.5Z";
      break;
    case "health":
      path =
        "M9.25 4.5A2.75 2.75 0 0 0 4.5 6.45c0 2.592 2.49 4.865 5.055 6.845a.75.75 0 0 0 .89 0C13.01 11.315 15.5 9.042 15.5 6.45a2.75 2.75 0 0 0-4.75-1.95l-.75.75-.75-.75Z";
      break;
    case "education":
      path =
        "M10.32 3.106a.75.75 0 0 0-.64 0l-6.5 3.12a.75.75 0 0 0 0 1.352l6.5 3.12a.75.75 0 0 0 .64 0l6.5-3.12a.75.75 0 0 0 0-1.352l-6.5-3.12ZM5.25 9.936v3.018c0 1.124 2.13 2.296 4.75 2.296s4.75-1.172 4.75-2.296V9.936l-3.78 1.814a2.25 2.25 0 0 1-1.94 0L5.25 9.936Z";
      break;
    default:
      break;
  }

  return (
    <span
      className={
        isIncome
          ? "fin-tx-icon fin-tx-icon-income"
          : "fin-tx-icon fin-tx-icon-expense"
      }
      aria-hidden="true"
    >
      <svg viewBox="0 0 20 20" fill="currentColor" className="h-[18px] w-[18px]">
        <path d={path} />
      </svg>
    </span>
  );
}

export function TransactionsWorkspace({
  accounts,
  transactions,
  totalFilteredCount,
  filters,
  defaultDateIso,
  currencyTotals,
  categoryTotals,
  currencySummaryError,
  categorySummaryError,
  ledgerError,
  hideHeader = false,
  createTrigger = 0,
}: TransactionsWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [manualFormState, setManualFormState] = useState<{
    open: boolean;
    editing: FinanceTransactionRow | null;
  }>({ open: false, editing: null });
  const [handledCreateTrigger, setHandledCreateTrigger] = useState(0);
  const [txToDelete, setTxToDelete] = useState<FinanceTransactionRow | null>(
    null
  );
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [busyTxId, setBusyTxId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isExternalCreateOpen = createTrigger > handledCreateTrigger;
  const isFormOpen = manualFormState.open || isExternalCreateOpen;
  const editingTx = manualFormState.open ? manualFormState.editing : null;

  const accountById = useMemo(() => {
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

  const availableFilterCategories: readonly TransactionCategory[] = filters.type
    ? getCategoriesForTransactionType(filters.type)
    : ALL_TRANSACTION_CATEGORIES;

  const totalPages = Math.max(
    1,
    Math.ceil(totalFilteredCount / FINANCE_TRANSACTIONS_PAGE_SIZE)
  );
  const currentPage = Math.min(filters.page, totalPages);
  const rangeStart =
    totalFilteredCount === 0
      ? 0
      : (currentPage - 1) * FINANCE_TRANSACTIONS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(
    currentPage * FINANCE_TRANSACTIONS_PAGE_SIZE,
    totalFilteredCount
  );

  const hasSubFilters = Boolean(
    filters.accountId || filters.type || filters.category
  );

  function openCreateDialog() {
    setHandledCreateTrigger(createTrigger);
    setManualFormState({ open: true, editing: null });
  }

  function openEditDialog(tx: FinanceTransactionRow) {
    setHandledCreateTrigger(createTrigger);
    setManualFormState({ open: true, editing: tx });
  }

  function closeFormDialog() {
    setHandledCreateTrigger(createTrigger);
    setManualFormState({ open: false, editing: null });
  }

  function navigateWithFilters(patch: Partial<FinanceLedgerFilters>) {
    const next: FinanceLedgerFilters = {
      ...filters,
      ...patch,
    };

    if (
      next.type &&
      next.category &&
      !isCategoryValidForType(next.type, next.category)
    ) {
      next.category = null;
    }

    const params = new URLSearchParams();
    params.set("month", next.month);
    if (next.accountId) params.set("account", next.accountId);
    if (next.type) params.set("type", next.type);
    if (next.category) params.set("category", next.category);
    if (next.page > 1) params.set("page", String(next.page));

    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    });
  }

  function handleConfirmDelete() {
    if (!txToDelete) return;
    const target = txToDelete;
    setBusyTxId(target.id);
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteTransactionAction({ id: target.id });
      setBusyTxId(null);
      setTxToDelete(null);

      if (result.status === "error") {
        setFeedback({
          type: "error",
          message: result.message ?? "Unable to delete transaction.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: result.message ?? "Transaction deleted.",
      });
    });
  }

  const hasUnresolvedAccounts = useMemo(
    () =>
      transactions.some((tx) => {
        const acct = accountById.get(tx.account_id);
        return !acct || !isSupportedCurrency(acct.currency);
      }),
    [transactions, accountById]
  );

  const deleteDialogAccount = txToDelete
    ? accountById.get(txToDelete.account_id)
    : undefined;
  const deleteDialogCurrency: SupportedCurrency | null =
    deleteDialogAccount && isSupportedCurrency(deleteDialogAccount.currency)
      ? deleteDialogAccount.currency
      : null;

  return (
    <div className="fin-stack">
      <MonthlySummary
        monthIso={filters.month}
        currencyTotals={currencyTotals}
        categoryTotals={categoryTotals}
        currencyError={currencySummaryError}
        categoryError={categorySummaryError}
        onMonthChange={(nextMonth) =>
          navigateWithFilters({ month: nextMonth, page: 1 })
        }
      />

      <section aria-labelledby="transactions-heading" className="fin-section">
        <div className="fin-section-header">
          <div>
            <h2 id="transactions-heading" className="fin-section-title">
              Transaction history · {formatMonthLabel(filters.month)}
            </h2>
            <p className="fin-section-subtitle">
              {totalFilteredCount === 0
                ? "No entries for the selected filters"
                : `${totalFilteredCount} ${totalFilteredCount === 1 ? "entry" : "entries"} matching current filters`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasSubFilters ? (
              <button
                type="button"
                onClick={() =>
                  navigateWithFilters({
                    accountId: null,
                    type: null,
                    category: null,
                    page: 1,
                  })
                }
                className="fin-btn fin-btn-secondary fin-btn-sm"
              >
                Clear filters
              </button>
            ) : null}

            {!hideHeader ? (
              <button
                type="button"
                onClick={openCreateDialog}
                disabled={!hasActiveAccounts}
                title={
                  hasActiveAccounts
                    ? "Record a new income or expense"
                    : "Create or restore an active account before recording transactions"
                }
                className="fin-btn fin-btn-primary"
              >
                Record Transaction
              </button>
            ) : null}
          </div>
        </div>

        {!hasActiveAccounts ? (
          <div className="fin-alert">
            <span className="text-[#A7B0BC]">
              Create an active account or restore an archived account above to
              record new transactions.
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

        {ledgerError ? (
          <div role="alert" className="fin-alert fin-alert-error">
            <span>{ledgerError}</span>
          </div>
        ) : null}

        {hasUnresolvedAccounts ? (
          <div role="alert" className="fin-alert fin-alert-warning">
            <span>
              One or more transactions reference an account whose details could
              not be loaded. Their amounts are not formatted with an assumed
              currency, and editing or deleting them is disabled until account
              details are available.
            </span>
          </div>
        ) : null}

        <div className="fin-card overflow-hidden">
          <div className="border-b border-[#20242C] p-4 sm:p-5">
            <div className="fin-filters-grid">
              <div>
                <label htmlFor="ledger-filter-account" className="fin-field-label">
                  Account
                </label>
                <select
                  id="ledger-filter-account"
                  value={filters.accountId ?? ""}
                  onChange={(event) =>
                    navigateWithFilters({
                      accountId: event.target.value || null,
                      page: 1,
                    })
                  }
                  disabled={isPending}
                  className="fin-control"
                >
                  <option value="">All accounts</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.currency})
                      {account.archived_at ? " · Archived" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ledger-filter-type" className="fin-field-label">
                  Type
                </label>
                <select
                  id="ledger-filter-type"
                  value={filters.type ?? ""}
                  onChange={(event) => {
                    const raw = event.target.value;
                    const nextType: TransactionType | null =
                      raw && isTransactionType(raw) ? raw : null;
                    navigateWithFilters({ type: nextType, page: 1 });
                  }}
                  disabled={isPending}
                  className="fin-control"
                >
                  <option value="">All types</option>
                  {TRANSACTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {TRANSACTION_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ledger-filter-category"
                  className="fin-field-label"
                >
                  Category
                </label>
                <select
                  id="ledger-filter-category"
                  value={filters.category ?? ""}
                  onChange={(event) => {
                    const raw = event.target.value;
                    const nextCategory: TransactionCategory | null =
                      raw && isTransactionCategory(raw) ? raw : null;
                    navigateWithFilters({ category: nextCategory, page: 1 });
                  }}
                  disabled={isPending}
                  className="fin-control"
                >
                  <option value="">All categories</option>
                  {availableFilterCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {TRANSACTION_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ledger-filter-month" className="fin-field-label">
                  Month
                </label>
                <input
                  id="ledger-filter-month"
                  type="month"
                  value={filters.month}
                  onChange={(event) => {
                    if (event.target.value) {
                      navigateWithFilters({
                        month: event.target.value,
                        page: 1,
                      });
                    }
                  }}
                  disabled={isPending}
                  className="fin-control"
                />
              </div>
            </div>
          </div>

          {transactions.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <h3 className="text-[15px] font-semibold text-[#F5F7FA]">
                {hasSubFilters
                  ? "No matching transactions"
                  : `No transactions in ${formatMonthLabel(filters.month)}`}
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-[14px] text-[#A7B0BC]">
                {hasSubFilters
                  ? "Adjust or clear your account, type, or category filters to view other transactions."
                  : "Record an income or expense to populate your transaction ledger."}
              </p>
              {hasSubFilters ? (
                <button
                  type="button"
                  onClick={() =>
                    navigateWithFilters({
                      accountId: null,
                      type: null,
                      category: null,
                      page: 1,
                    })
                  }
                  className="fin-btn fin-btn-secondary fin-btn-sm mt-4"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          ) : (
            <div className="fin-ledger-list">
              {transactions.map((tx) => {
                const account = accountById.get(tx.account_id);
                const resolvedCurrency: SupportedCurrency | null =
                  account && isSupportedCurrency(account.currency)
                    ? account.currency
                    : null;
                const isAccountUnavailable = !account || !resolvedCurrency;
                const isRowBusy = isPending && busyTxId === tx.id;
                const categoryLabel = getCategoryLabel(tx.category);
                const typeBadge = getTransactionTypeBadge(tx.type);

                return (
                  <div key={tx.id} className="fin-ledger-row">
                    <div className="fin-ledger-left">
                      <CategoryBadgeIcon
                        category={tx.category}
                        type={tx.type}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[15px] font-medium text-[#F5F7FA]">
                            {tx.description || categoryLabel}
                          </p>
                          <span className="fin-badge">{categoryLabel}</span>
                          <span className={typeBadge.className}>
                            {typeBadge.label}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#A7B0BC]">
                          {isAccountUnavailable ? (
                            <span className="fin-text-amber font-medium">
                              Account unavailable
                            </span>
                          ) : (
                            <span>
                              {account.name}
                              {account.archived_at ? " (Archived)" : ""}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {tx.transaction_date}
                          </span>
                        </div>

                        {isAccountUnavailable ? (
                          <p className="fin-text-amber mt-1 text-[12px]">
                            Account details unavailable — edit and delete are
                            disabled.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="fin-ledger-right">
                      {isAccountUnavailable ? (
                        <span className="fin-text-amber text-[13px] font-medium">
                          Amount unavailable
                        </span>
                      ) : (
                        <span
                          className={
                            tx.type === "income"
                              ? "fin-tx-amount fin-text-income"
                              : "fin-tx-amount fin-text-expense"
                          }
                        >
                          {formatSignedTransactionAmount(
                            tx.amount_minor,
                            tx.type,
                            resolvedCurrency
                          )}
                        </span>
                      )}

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isAccountUnavailable) return;
                            openEditDialog(tx);
                          }}
                          disabled={isRowBusy || isAccountUnavailable}
                          title={
                            isAccountUnavailable
                              ? "Account details unavailable. Refresh before editing this transaction."
                              : "Edit transaction"
                          }
                          className="fin-btn fin-btn-secondary fin-btn-sm"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isAccountUnavailable) return;
                            setTxToDelete(tx);
                          }}
                          disabled={isRowBusy || isAccountUnavailable}
                          title={
                            isAccountUnavailable
                              ? "Account details unavailable. Refresh before deleting this transaction."
                              : "Delete transaction"
                          }
                          className={
                            isAccountUnavailable
                              ? "fin-btn fin-btn-secondary fin-btn-sm"
                              : "fin-btn fin-btn-danger-ghost fin-btn-sm"
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {totalFilteredCount > 0 ? (
            <div className="flex flex-col gap-3 border-t border-[#20242C] px-4 py-4 text-[13px] text-[#A7B0BC] sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <span className="tabular-nums">
                Showing {rangeStart}–{rangeEnd} of {totalFilteredCount}{" "}
                {totalFilteredCount === 1 ? "transaction" : "transactions"}
              </span>

              {totalPages > 1 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithFilters({
                        page: Math.max(1, currentPage - 1),
                      })
                    }
                    disabled={isPending || currentPage <= 1}
                    className="fin-btn fin-btn-secondary fin-btn-sm"
                  >
                    Previous
                  </button>
                  <span className="px-1 font-medium tabular-nums text-[#F5F7FA]">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithFilters({
                        page: Math.min(totalPages, currentPage + 1),
                      })
                    }
                    disabled={isPending || currentPage >= totalPages}
                    className="fin-btn fin-btn-secondary fin-btn-sm"
                  >
                    Next
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      {isFormOpen ? (
        <TransactionFormDialog
          key={editingTx ? editingTx.id : "create-transaction"}
          transaction={editingTx}
          accounts={accounts}
          defaultDateIso={defaultDateIso}
          defaultAccountId={filters.accountId}
          onClose={closeFormDialog}
          onSuccess={(message) => {
            setFeedback({ type: "success", message });
          }}
        />
      ) : null}

      {txToDelete ? (
        <DeleteTransactionDialog
          transaction={txToDelete}
          accountName={deleteDialogAccount?.name ?? null}
          currency={deleteDialogCurrency}
          isDeleting={isPending && busyTxId === txToDelete.id}
          onCancel={() => setTxToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      ) : null}
    </div>
  );
}
