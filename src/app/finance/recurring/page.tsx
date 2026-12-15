import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RecurringDashboard } from "@/components/finance/recurring-dashboard";
import { AppHeader } from "@/components/layout/app-header";
import { getLocalFinanceDateContext } from "@/lib/finance/reporting";
import type {
  FinanceAccountRow,
  FinanceRecurringOccurrenceRow,
  FinanceRecurringRuleRow,
} from "@/lib/validations/finance";
import { createClient } from "@/utils/supabase/server";

export const metadata: Metadata = {
  title: "Recurring Transactions — MyPilot",
  description:
    "Manage recurring income and expense schedules and confirm pending occurrences in MyPilot.",
};

async function FinanceRecurringContent() {
  await io();
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?next=/finance/recurring");
  }

  // Run on-demand synchronization and profile timezone lookup before querying rules/occurrences.
  const [{ data: profile }, { error: syncError }] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.rpc("sync_due_finance_recurring_occurrences"),
  ]);

  const dateContext = getLocalFinanceDateContext(profile?.timezone);
  const syncWarning = syncError
    ? "Unable to check for newly due recurring transactions right now. Existing rules and pending items are shown below."
    : undefined;

  // Fetch accounts (including archived status & currency), recurring rules, and pending occurrences in parallel.
  const [
    { data: accountsData, error: accountsError },
    { data: rulesData, error: rulesError },
    { data: occurrencesData, error: occurrencesError },
  ] = await Promise.all([
    supabase
      .from("finance_accounts")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("finance_recurring_rules")
      .select("*")
      .order("is_paused", { ascending: true })
      .order("next_due_date", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("finance_recurring_occurrences")
      .select("*")
      .eq("status", "pending")
      .order("scheduled_date", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const accounts: FinanceAccountRow[] = accountsError
    ? []
    : (accountsData ?? []);
  const rules: FinanceRecurringRuleRow[] = rulesError ? [] : (rulesData ?? []);
  const pendingOccurrences: FinanceRecurringOccurrenceRow[] = occurrencesError
    ? []
    : (occurrencesData ?? []);

  const accountsLoadError = accountsError
    ? "Unable to load your finance accounts right now. Creating, editing, and confirming recurring transactions are temporarily disabled."
    : undefined;
  const rulesLoadError = rulesError
    ? "Unable to load your recurring rules right now. Please refresh and try again."
    : undefined;
  const occurrencesLoadError = occurrencesError
    ? "Unable to load pending recurring confirmations right now. Please refresh and try again."
    : undefined;

  return (
    <div className="fin-shell font-sans">
      <AppHeader activePage="finance" userEmail={user.email} variant="finance" />

      <main className="fin-main">
        <RecurringDashboard
          accounts={accounts}
          rules={rules}
          pendingOccurrences={pendingOccurrences}
          localTodayIso={dateContext.todayIso}
          syncWarning={syncWarning}
          accountsLoadError={accountsLoadError}
          rulesLoadError={rulesLoadError}
          occurrencesLoadError={occurrencesLoadError}
        />
      </main>
    </div>
  );
}

function FinanceRecurringFallback() {
  return (
    <div className="fin-shell items-center justify-center px-6 font-sans">
      <div className="flex items-center gap-2.5 text-sm text-[#A7B0BC]">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
        Loading recurring transactions…
      </div>
    </div>
  );
}

export default function FinanceRecurringPage() {
  return (
    <Suspense fallback={<FinanceRecurringFallback />}>
      <FinanceRecurringContent />
    </Suspense>
  );
}
