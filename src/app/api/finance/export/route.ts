import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  buildFinanceTransactionsCsv,
  CSV_EXPORT_CHUNK_SIZE,
  CSV_EXPORT_MAX_ROWS,
  type CsvExportAccountMeta,
  parseCsvExportParams,
} from "@/lib/finance/csv";
import type { FinanceTransactionRow } from "@/lib/validations/finance";
import { createClient } from "@/utils/supabase/server";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to export transactions." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const url = new URL(request.url);
  const parsed = parseCsvExportParams(url.searchParams);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { startDate, endDate, accountId, type } = parsed.data;

  // Load user accounts under RLS (including archived accounts for historical exports)
  const { data: accounts, error: accountsError } = await supabase
    .from("finance_accounts")
    .select("id, name, currency, archived_at");

  if (accountsError) {
    return NextResponse.json(
      { error: "Unable to load account details for export. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const accountById = new Map<string, CsvExportAccountMeta>();
  for (const account of accounts ?? []) {
    accountById.set(account.id, account);
  }

  if (accountId && !accountById.has(accountId)) {
    return NextResponse.json(
      { error: "Selected account was not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const exportedRows: FinanceTransactionRow[] = [];
  let offset = 0;

  while (true) {
    let query = supabase
      .from("finance_transactions")
      .select("*", offset === 0 ? { count: "exact" } : undefined)
      .gte("transaction_date", startDate)
      .lte("transaction_date", endDate);

    if (accountId) {
      query = query.eq("account_id", accountId);
    }
    if (type) {
      query = query.eq("type", type);
    }

    const { data, count, error } = await query
      .order("transaction_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + CSV_EXPORT_CHUNK_SIZE - 1);

    if (error) {
      // If a concurrent deletion shrinks total rows while paging, PGRST103 signals end of stream.
      if (offset > 0 && error.code === "PGRST103") {
        break;
      }

      return NextResponse.json(
        { error: "Unable to fetch transactions for export. Please try again." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      offset === 0 &&
      typeof count === "number" &&
      count > CSV_EXPORT_MAX_ROWS
    ) {
      return NextResponse.json(
        {
          error: `This export contains ${count.toLocaleString("en-US")} rows, which exceeds the ${CSV_EXPORT_MAX_ROWS.toLocaleString("en-US")}-row maximum. Please narrow your date range or add an account/type filter.`,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const batch = data ?? [];
    if (batch.length === 0) {
      break;
    }

    if (exportedRows.length + batch.length > CSV_EXPORT_MAX_ROWS) {
      return NextResponse.json(
        {
          error: `Export exceeds the ${CSV_EXPORT_MAX_ROWS.toLocaleString("en-US")}-row maximum. Please narrow your date range or add an account/type filter.`,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    exportedRows.push(...batch);

    if (batch.length < CSV_EXPORT_CHUNK_SIZE) {
      break;
    }

    offset += CSV_EXPORT_CHUNK_SIZE;
  }

  let csvContent: string;
  try {
    csvContent = buildFinanceTransactionsCsv(exportedRows, accountById);
  } catch {
    return NextResponse.json(
      {
        error:
          "Unable to format exported transactions due to missing or unsupported account currency data.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const filename = `mypilot-finance-${startDate}_to_${endDate}.csv`;

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
