-- Migration: Create public.finance_budgets table, constraints, RLS policies, column grants, and immutability trigger
-- Milestone: Personal Finance Step 4A (Monthly Budgets)

-- 1. Create public.finance_budgets table
CREATE TABLE IF NOT EXISTS public.finance_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_month date NOT NULL,
  currency char(3) NOT NULL DEFAULT 'PKR',
  category text NOT NULL,
  amount_minor bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT finance_budgets_month_first_day CHECK (
    EXTRACT(DAY FROM budget_month) = 1
  ),
  CONSTRAINT finance_budgets_currency_valid CHECK (
    currency IN ('PKR', 'USD', 'GBP', 'EUR', 'AED', 'SAR', 'JPY', 'KWD')
  ),
  CONSTRAINT finance_budgets_category_valid CHECK (
    category IN ('food', 'transport', 'shopping', 'bills', 'health', 'education', 'other')
  ),
  CONSTRAINT finance_budgets_amount_minor_valid CHECK (
    amount_minor > 0 AND amount_minor <= 9007199254740991
  ),
  CONSTRAINT finance_budgets_user_month_currency_category_unique
    UNIQUE (user_id, budget_month, currency, category)
);

COMMENT ON TABLE public.finance_budgets IS
  'User monthly spending budgets by currency and expense category for MyPilot Personal Finance.';

-- 2. Enable Row Level Security
ALTER TABLE public.finance_budgets ENABLE ROW LEVEL SECURITY;

-- 3. Restrict privileges on public.finance_budgets (least privilege; only amount_minor is updatable)
REVOKE ALL ON TABLE public.finance_budgets FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.finance_budgets TO authenticated;
GRANT INSERT (
  budget_month,
  currency,
  category,
  amount_minor
) ON public.finance_budgets TO authenticated;
GRANT UPDATE (
  amount_minor
) ON public.finance_budgets TO authenticated;
GRANT ALL ON TABLE public.finance_budgets TO service_role;

-- 4. RLS Policies for public.finance_budgets
DROP POLICY IF EXISTS "Users can select own finance budgets" ON public.finance_budgets;
CREATE POLICY "Users can select own finance budgets"
  ON public.finance_budgets
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own finance budgets" ON public.finance_budgets;
CREATE POLICY "Users can insert own finance budgets"
  ON public.finance_budgets
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own finance budgets" ON public.finance_budgets;
CREATE POLICY "Users can update own finance budgets"
  ON public.finance_budgets
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own finance budgets" ON public.finance_budgets;
CREATE POLICY "Users can delete own finance budgets"
  ON public.finance_budgets
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 5. Immutability & updated_at trigger for public.finance_budgets
CREATE OR REPLACE FUNCTION public.set_finance_budgets_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Budget ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.budget_month IS DISTINCT FROM OLD.budget_month THEN
    RAISE EXCEPTION 'Budget month cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.currency IS DISTINCT FROM OLD.currency THEN
    RAISE EXCEPTION 'Budget currency cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.category IS DISTINCT FROM OLD.category THEN
    RAISE EXCEPTION 'Budget category cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_finance_budgets_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_finance_budgets_updated_at ON public.finance_budgets;
CREATE TRIGGER set_finance_budgets_updated_at
  BEFORE UPDATE ON public.finance_budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_finance_budgets_updated_at();
