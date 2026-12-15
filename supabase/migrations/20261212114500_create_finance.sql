-- Migration: Create public.finance_accounts and public.finance_transactions tables, indexes, RLS policies, and integrity triggers
-- Milestone: Personal Finance MVP database foundation

-- 1. Create public.finance_accounts table
CREATE TABLE IF NOT EXISTS public.finance_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  account_type text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'PKR',
  opening_balance_minor bigint NOT NULL DEFAULT 0,
  archived_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT finance_accounts_id_user_id_unique UNIQUE (id, user_id),
  CONSTRAINT finance_accounts_name_not_empty CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT finance_accounts_type_valid CHECK (account_type IN ('cash', 'bank', 'digital_wallet')),
  CONSTRAINT finance_accounts_currency_valid CHECK (
    currency IN ('PKR', 'USD', 'GBP', 'EUR', 'AED', 'SAR', 'JPY', 'KWD')
  ),
  CONSTRAINT finance_accounts_opening_balance_safe CHECK (
    opening_balance_minor BETWEEN -9007199254740991 AND 9007199254740991
  )
);

COMMENT ON TABLE public.finance_accounts IS 'User financial accounts (cash, bank, digital wallets) for MyPilot Personal Finance.';

-- 2. Create public.finance_transactions table
CREATE TABLE IF NOT EXISTS public.finance_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  type text NOT NULL,
  amount_minor bigint NOT NULL,
  category text NOT NULL,
  transaction_date date NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT finance_transactions_account_owner_fkey FOREIGN KEY (account_id, user_id)
    REFERENCES public.finance_accounts (id, user_id) ON DELETE RESTRICT,
  CONSTRAINT finance_transactions_type_valid CHECK (type IN ('income', 'expense')),
  CONSTRAINT finance_transactions_amount_minor_valid CHECK (
    amount_minor > 0 AND amount_minor <= 9007199254740991
  ),
  CONSTRAINT finance_transactions_type_category_valid CHECK (
    (type = 'income' AND category IN ('salary', 'other'))
    OR
    (type = 'expense' AND category IN ('food', 'transport', 'shopping', 'bills', 'health', 'education', 'other'))
  )
);

COMMENT ON TABLE public.finance_transactions IS 'User income and expense transactions for MyPilot Personal Finance.';

-- 3. Indexes for ownership, account balances, monthly summaries, and category breakdowns
CREATE INDEX IF NOT EXISTS finance_accounts_user_id_idx
  ON public.finance_accounts (user_id);

CREATE INDEX IF NOT EXISTS finance_accounts_user_id_active_sort_idx
  ON public.finance_accounts (user_id, sort_order)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS finance_transactions_user_id_date_idx
  ON public.finance_transactions (user_id, transaction_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS finance_transactions_user_id_account_id_idx
  ON public.finance_transactions (user_id, account_id);

CREATE INDEX IF NOT EXISTS finance_transactions_account_owner_idx
  ON public.finance_transactions (account_id, user_id);

CREATE INDEX IF NOT EXISTS finance_transactions_user_id_category_date_idx
  ON public.finance_transactions (user_id, category, transaction_date DESC);

-- 4. Enable Row Level Security on both tables
ALTER TABLE public.finance_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;

-- 5. Restrict privileges on public.finance_accounts (least privilege; currency/id/user_id/timestamps immutable on UPDATE)
REVOKE ALL ON TABLE public.finance_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.finance_accounts TO authenticated;
GRANT INSERT (
  name,
  account_type,
  currency,
  opening_balance_minor,
  archived_at,
  sort_order
) ON public.finance_accounts TO authenticated;
GRANT UPDATE (
  name,
  account_type,
  opening_balance_minor,
  archived_at,
  sort_order
) ON public.finance_accounts TO authenticated;
GRANT ALL ON TABLE public.finance_accounts TO service_role;

-- 6. Restrict privileges on public.finance_transactions (least privilege; account_id/id/user_id/timestamps immutable on UPDATE)
REVOKE ALL ON TABLE public.finance_transactions FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.finance_transactions TO authenticated;
GRANT INSERT (
  account_id,
  type,
  amount_minor,
  category,
  transaction_date,
  description
) ON public.finance_transactions TO authenticated;
GRANT UPDATE (
  type,
  amount_minor,
  category,
  transaction_date,
  description
) ON public.finance_transactions TO authenticated;
GRANT ALL ON TABLE public.finance_transactions TO service_role;

-- 7. RLS Policies for public.finance_accounts
DROP POLICY IF EXISTS "Users can select own finance accounts" ON public.finance_accounts;
CREATE POLICY "Users can select own finance accounts"
  ON public.finance_accounts
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own finance accounts" ON public.finance_accounts;
CREATE POLICY "Users can insert own finance accounts"
  ON public.finance_accounts
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own finance accounts" ON public.finance_accounts;
CREATE POLICY "Users can update own finance accounts"
  ON public.finance_accounts
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own finance accounts" ON public.finance_accounts;
CREATE POLICY "Users can delete own finance accounts"
  ON public.finance_accounts
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. RLS Policies for public.finance_transactions
DROP POLICY IF EXISTS "Users can select own finance transactions" ON public.finance_transactions;
CREATE POLICY "Users can select own finance transactions"
  ON public.finance_transactions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own finance transactions" ON public.finance_transactions;
CREATE POLICY "Users can insert own finance transactions"
  ON public.finance_transactions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own finance transactions" ON public.finance_transactions;
CREATE POLICY "Users can update own finance transactions"
  ON public.finance_transactions
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own finance transactions" ON public.finance_transactions;
CREATE POLICY "Users can delete own finance transactions"
  ON public.finance_transactions
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 9. Integrity & updated_at trigger for public.finance_accounts (no financial calculations)
CREATE OR REPLACE FUNCTION public.set_finance_accounts_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.currency IS DISTINCT FROM OLD.currency THEN
    RAISE EXCEPTION 'Account currency cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Account ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_finance_accounts_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_finance_accounts_updated_at ON public.finance_accounts;
CREATE TRIGGER set_finance_accounts_updated_at
  BEFORE UPDATE ON public.finance_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_finance_accounts_updated_at();

-- 10. Integrity & updated_at trigger for public.finance_transactions (no financial calculations)
CREATE OR REPLACE FUNCTION public.set_finance_transactions_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.account_id IS DISTINCT FROM OLD.account_id THEN
    RAISE EXCEPTION 'Transaction account_id cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Transaction ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_finance_transactions_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_finance_transactions_updated_at ON public.finance_transactions;
CREATE TRIGGER set_finance_transactions_updated_at
  BEFORE UPDATE ON public.finance_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_finance_transactions_updated_at();

-- 11. Prevent inserting new transactions against archived accounts
CREATE OR REPLACE FUNCTION public.validate_finance_transaction_account()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_archived_at timestamptz;
BEGIN
  SELECT a.archived_at
  INTO v_archived_at
  FROM public.finance_accounts AS a
  WHERE a.id = NEW.account_id
    AND a.user_id = NEW.user_id
  FOR SHARE;

  -- If not found, the composite ownership FK rejects the insert.
  IF FOUND AND v_archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot create transactions for an archived account'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_finance_transaction_account() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validate_finance_transaction_account ON public.finance_transactions;
CREATE TRIGGER validate_finance_transaction_account
  BEFORE INSERT ON public.finance_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_transaction_account();
