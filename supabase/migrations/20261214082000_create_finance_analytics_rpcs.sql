-- Migration: Create read-only SECURITY INVOKER monthly trends reporting RPC for Personal Finance Analytics
-- Milestone: Personal Finance Step 5A (6-month & 12-month Income vs Expenses Trends)

CREATE OR REPLACE FUNCTION public.get_finance_monthly_trends(
  p_range_start date,
  p_range_end date
)
RETURNS TABLE (
  bucket_month date,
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
    date_trunc('month', t.transaction_date::timestamp)::date AS bucket_month,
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
    AND p_range_start IS NOT NULL
    AND p_range_end IS NOT NULL
    AND EXTRACT(DAY FROM p_range_start) = 1
    AND EXTRACT(DAY FROM p_range_end) = 1
    AND p_range_start < p_range_end
    AND p_range_end <= (p_range_start + INTERVAL '24 months')::date
    AND t.transaction_date >= p_range_start
    AND t.transaction_date < p_range_end
  GROUP BY date_trunc('month', t.transaction_date::timestamp)::date, a.currency
  ORDER BY bucket_month ASC, a.currency ASC;
$$;

COMMENT ON FUNCTION public.get_finance_monthly_trends(date, date) IS
  'Returns exact monthly income, expense, net totals, and transaction count as text grouped by (bucket_month, currency) over a validated first-of-month half-open range [p_range_start, p_range_end) up to 24 months, including archived accounts.';

REVOKE ALL ON FUNCTION public.get_finance_monthly_trends(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_finance_monthly_trends(date, date) TO authenticated;
