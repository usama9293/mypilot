-- Migration: Prevent changing opening_balance_minor on public.finance_accounts once transactions exist
-- Milestone: Personal Finance opening-balance integrity & concurrency protection

CREATE OR REPLACE FUNCTION public.prevent_finance_account_opening_balance_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.opening_balance_minor IS DISTINCT FROM OLD.opening_balance_minor THEN
    -- In PostgreSQL 18, a normal UPDATE acquires its target row lock before executing
    -- the row-level BEFORE UPDATE trigger. Because opening_balance_minor is a non-key
    -- column, the UPDATE acquires FOR NO KEY UPDATE on the finance_accounts row.
    -- That conflicts with the FOR SHARE lock held by validate_finance_transaction_account()
    -- during BEFORE INSERT on public.finance_transactions, serializing concurrent
    -- first-transaction inserts against opening-balance updates:
    --   1. If an INSERT holds FOR SHARE, this UPDATE blocks until the INSERT commits or
    --      rolls back; the subsequent EXISTS query in this VOLATILE trigger function runs
    --      with a fresh READ COMMITTED snapshot and sees the newly committed transaction.
    --   2. If this UPDATE acquires FOR NO KEY UPDATE first (with 0 transactions), any
    --      concurrent INSERT blocks on FOR SHARE until this UPDATE commits or rolls back.
    -- The explicit FOR NO KEY UPDATE below keeps this row-locking contract explicit.
    PERFORM 1
    FROM public.finance_accounts AS a
    WHERE a.id = OLD.id
      AND a.user_id = OLD.user_id
    FOR NO KEY UPDATE;

    IF EXISTS (
      SELECT 1
      FROM public.finance_transactions AS t
      WHERE t.account_id = OLD.id
        AND t.user_id = OLD.user_id
    ) THEN
      RAISE EXCEPTION 'Opening balance cannot be changed once an account has transactions'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_finance_account_opening_balance_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prevent_finance_account_opening_balance_change ON public.finance_accounts;
CREATE TRIGGER prevent_finance_account_opening_balance_change
  BEFORE UPDATE ON public.finance_accounts
  FOR EACH ROW
  WHEN (NEW.opening_balance_minor IS DISTINCT FROM OLD.opening_balance_minor)
  EXECUTE FUNCTION public.prevent_finance_account_opening_balance_change();
