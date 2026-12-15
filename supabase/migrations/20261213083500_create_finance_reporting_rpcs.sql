-- Migration: Create read-only SECURITY INVOKER reporting RPCs for Personal Finance
-- Milestone: Personal Finance Step 2A (Account balances & monthly currency/category summaries)

-- 1. All-time account summaries (balances & transaction counts across active and archived accounts)
CREATE OR REPLACE FUNCTION public.get_finance_account_summaries()
RETURNS TABLE (
  account_id uuid,
  currency text,
  opening_balance_minor text,
  total_income_minor text,
  total_expense_minor text,
  current_balance_minor text,
  transaction_count text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    a.id AS account_id,
    a.currency::text AS currency,
    a.opening_balance_minor::numeric::text AS opening_balance_minor,
    COALESCE(
      SUM(CASE WHEN t.type = 'income' THEN t.amount_minor::numeric ELSE 0::numeric END),
      0::numeric
    )::text AS total_income_minor,
    COALESCE(
      SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor::numeric ELSE 0::numeric END),
      0::numeric
    )::text AS total_expense_minor,
    (
      a.opening_balance_minor::numeric
      + COALESCE(
          SUM(CASE WHEN t.type = 'income' THEN t.amount_minor::numeric ELSE 0::numeric END),
          0::numeric
        )
      - COALESCE(
          SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor::numeric ELSE 0::numeric END),
          0::numeric
        )
    )::text AS current_balance_minor,
    COUNT(t.id)::text AS transaction_count
  FROM public.finance_accounts AS a
  LEFT JOIN public.finance_transactions AS t
    ON t.account_id = a.id
   AND t.user_id = a.user_id
  WHERE a.user_id = (SELECT auth.uid())
  GROUP BY a.id, a.currency, a.opening_balance_minor, a.sort_order, a.created_at
  ORDER BY a.sort_order ASC, a.created_at DESC, a.id ASC;
$$;

COMMENT ON FUNCTION public.get_finance_account_summaries() IS
  'Returns exact all-time opening balance, income, expense, current balance, and transaction count as text for every account owned by the authenticated user (active and archived).';

REVOKE ALL ON FUNCTION public.get_finance_account_summaries() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_finance_account_summaries() TO authenticated;

-- 2. Monthly income, expense, and net totals grouped by currency (half-open range [p_month_start, p_month_end))
CREATE OR REPLACE FUNCTION public.get_finance_monthly_currency_totals(
  p_month_start date,
  p_month_end date
)
RETURNS TABLE (
  currency text,
  total_income_minor text,
  total_expense_minor text,
  net_minor text,
  transaction_count text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    a.currency::text AS currency,
    COALESCE(
      SUM(CASE WHEN t.type = 'income' THEN t.amount_minor::numeric ELSE 0::numeric END),
      0::numeric
    )::text AS total_income_minor,
    COALESCE(
      SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor::numeric ELSE 0::numeric END),
      0::numeric
    )::text AS total_expense_minor,
    (
      COALESCE(
        SUM(CASE WHEN t.type = 'income' THEN t.amount_minor::numeric ELSE 0::numeric END),
        0::numeric
      )
      - COALESCE(
          SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor::numeric ELSE 0::numeric END),
          0::numeric
        )
    )::text AS net_minor,
    COUNT(t.id)::text AS transaction_count
  FROM public.finance_transactions AS t
  INNER JOIN public.finance_accounts AS a
    ON a.id = t.account_id
   AND a.user_id = t.user_id
  WHERE t.user_id = (SELECT auth.uid())
    AND a.user_id = (SELECT auth.uid())
    AND p_month_start IS NOT NULL
    AND p_month_end IS NOT NULL
    AND p_month_start < p_month_end
    AND t.transaction_date >= p_month_start
    AND t.transaction_date < p_month_end
  GROUP BY a.currency
  ORDER BY a.currency ASC;
$$;

COMMENT ON FUNCTION public.get_finance_monthly_currency_totals(date, date) IS
  'Returns exact monthly income, expense, net totals, and transaction count as text grouped by account currency for [p_month_start, p_month_end), including archived accounts.';

REVOKE ALL ON FUNCTION public.get_finance_monthly_currency_totals(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_finance_monthly_currency_totals(date, date) TO authenticated;

-- 3. Monthly expense breakdown grouped by currency and category (half-open range [p_month_start, p_month_end))
CREATE OR REPLACE FUNCTION public.get_finance_monthly_category_totals(
  p_month_start date,
  p_month_end date
)
RETURNS TABLE (
  currency text,
  category text,
  total_expense_minor text,
  transaction_count text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    a.currency::text AS currency,
    t.category::text AS category,
    SUM(t.amount_minor::numeric)::text AS total_expense_minor,
    COUNT(t.id)::text AS transaction_count
  FROM public.finance_transactions AS t
  INNER JOIN public.finance_accounts AS a
    ON a.id = t.account_id
   AND a.user_id = t.user_id
  WHERE t.user_id = (SELECT auth.uid())
    AND a.user_id = (SELECT auth.uid())
    AND t.type = 'expense'
    AND p_month_start IS NOT NULL
    AND p_month_end IS NOT NULL
    AND p_month_start < p_month_end
    AND t.transaction_date >= p_month_start
    AND t.transaction_date < p_month_end
  GROUP BY a.currency, t.category
  ORDER BY a.currency ASC, SUM(t.amount_minor::numeric) DESC, t.category ASC;
$$;

COMMENT ON FUNCTION public.get_finance_monthly_category_totals(date, date) IS
  'Returns exact monthly expense totals and transaction count as text grouped by account currency and category for [p_month_start, p_month_end), including archived accounts.';

REVOKE ALL ON FUNCTION public.get_finance_monthly_category_totals(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_finance_monthly_category_totals(date, date) TO authenticated;
