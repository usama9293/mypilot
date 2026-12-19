import Link from "next/link";
import { DashboardSectionError } from "@/components/dashboard/dashboard-section-error";
import type { FinanceBriefingSection } from "@/lib/dashboard/briefing";

type DashboardFinanceSectionProps = {
  finance: FinanceBriefingSection;
  monthLabel?: string;
};

export function DashboardFinanceSection({
  finance,
  monthLabel,
}: DashboardFinanceSectionProps) {
  return (
    <section
      aria-labelledby="dashboard-finance-heading"
      className="flex flex-col rounded-2xl border border-[#2a2f38] bg-[#14161b] p-6 shadow-xs"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2
            id="dashboard-finance-heading"
            className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
          >
            Finance
          </h2>
          <p className="mt-0.5 text-xs text-[#a7b0bc]">
            {monthLabel
              ? `${monthLabel} cash flow by currency`
              : "Monthly cash flow by currency"}
          </p>
        </div>
        <Link
          href="/finance"
          className="text-xs font-medium text-[#a7b0bc] transition-colors hover:text-zinc-100"
        >
          Open Finance &rarr;
        </Link>
      </div>

      <div className="mt-4 flex-1 space-y-3">
        {finance.pendingRecurringCount !== null &&
        finance.pendingRecurringCount > 0 ? (
          <Link
            href="/finance/recurring"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900 transition-colors hover:border-amber-300 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <span>
              {finance.pendingRecurringCount} recurring{" "}
              {finance.pendingRecurringCount === 1
                ? "transaction"
                : "transactions"}{" "}
              pending confirmation
            </span>
            <span className="shrink-0">Review &rarr;</span>
          </Link>
        ) : null}

        {finance.error ? (
          <DashboardSectionError
            title="Unable to load monthly finance totals"
            message={finance.error}
          />
        ) : finance.currencies.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2a2f38] bg-[#1b1e24]/60 px-4 py-8 text-center">
            <p className="text-sm font-medium text-zinc-200">
              No transactions this month
            </p>
            <p className="mt-1 text-xs text-[#a7b0bc]">
              Record income or expenses in Finance to see your monthly cash
              flow.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {finance.hasMalformedData ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Some currency rows could not be parsed and were omitted.
              </p>
            ) : null}

            {finance.currencies.map((entry) => {
              const netClass =
                entry.netDirection === "positive"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : entry.netDirection === "negative"
                    ? "text-red-600 dark:text-red-400"
                    : "text-zinc-900 dark:text-zinc-100";

              return (
                <div
                  key={entry.currency}
                  className="rounded-xl border border-[#2a2f38] bg-[#1b1e24] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-[#2a2f38] bg-[#14161b] px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                      {entry.currency}
                    </span>
                    <span className="text-xs text-[#a7b0bc]">
                      {entry.transactionCount} transactions
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <dt className="text-[#a7b0bc]">
                        Income
                      </dt>
                      <dd className="mt-1 truncate font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {entry.formattedIncome}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#a7b0bc]">
                        Expenses
                      </dt>
                      <dd className="mt-1 truncate font-semibold tabular-nums text-red-600 dark:text-red-400">
                        {entry.formattedExpense}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#a7b0bc]">Net</dt>
                      <dd
                        className={`mt-1 truncate font-semibold tabular-nums ${netClass}`}
                      >
                        {entry.formattedNet}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
