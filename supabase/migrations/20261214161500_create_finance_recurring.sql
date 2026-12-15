-- Migration: Create public.finance_recurring_rules and public.finance_recurring_occurrences tables,
--            RLS policies, column-level grants, snapshot/ownership triggers, and SECURITY DEFINER RPCs
-- Milestone: Personal Finance Step 6A (Recurring Transactions — On-Demand Pending Confirmation MVP)

-- 1. Prerequisite composite unique key on public.finance_transactions so occurrences can link with ownership FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'finance_transactions_id_user_id_unique'
      AND conrelid = 'public.finance_transactions'::pg_catalog.regclass
  ) THEN
    ALTER TABLE public.finance_transactions
      ADD CONSTRAINT finance_transactions_id_user_id_unique UNIQUE (id, user_id);
  END IF;
END;
$$;

-- 2. Create public.finance_recurring_rules table
CREATE TABLE IF NOT EXISTS public.finance_recurring_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  type text NOT NULL,
  category text NOT NULL,
  amount_minor bigint NOT NULL,
  description text,
  frequency text NOT NULL,
  start_date date NOT NULL,
  end_date date,
  next_due_date date NOT NULL,
  is_paused boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT finance_recurring_rules_id_user_id_unique UNIQUE (id, user_id),
  CONSTRAINT finance_recurring_rules_account_owner_fkey FOREIGN KEY (account_id, user_id)
    REFERENCES public.finance_accounts (id, user_id) ON DELETE RESTRICT,
  CONSTRAINT finance_recurring_rules_type_valid CHECK (type IN ('income', 'expense')),
  CONSTRAINT finance_recurring_rules_amount_minor_valid CHECK (
    amount_minor > 0 AND amount_minor <= 9007199254740991
  ),
  CONSTRAINT finance_recurring_rules_type_category_valid CHECK (
    (type = 'income' AND category IN ('salary', 'other'))
    OR
    (type = 'expense' AND category IN ('food', 'transport', 'shopping', 'bills', 'health', 'education', 'other'))
  ),
  CONSTRAINT finance_recurring_rules_frequency_valid CHECK (
    frequency IN ('daily', 'weekly', 'monthly')
  ),
  CONSTRAINT finance_recurring_rules_end_date_valid CHECK (
    end_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT finance_recurring_rules_next_due_date_valid CHECK (
    next_due_date >= start_date
  )
);

COMMENT ON TABLE public.finance_recurring_rules IS
  'Recurring income and expense schedule templates for MyPilot Personal Finance.';

-- 3. Create public.finance_recurring_occurrences table (immutable per-occurrence snapshots)
CREATE TABLE IF NOT EXISTS public.finance_recurring_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_id uuid NOT NULL,
  account_id uuid NOT NULL,
  type text NOT NULL,
  category text NOT NULL,
  amount_minor bigint NOT NULL,
  description text,
  scheduled_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  transaction_id uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT finance_recurring_occurrences_rule_owner_fkey FOREIGN KEY (rule_id, user_id)
    REFERENCES public.finance_recurring_rules (id, user_id) ON DELETE CASCADE,
  CONSTRAINT finance_recurring_occurrences_account_owner_fkey FOREIGN KEY (account_id, user_id)
    REFERENCES public.finance_accounts (id, user_id) ON DELETE RESTRICT,
  CONSTRAINT finance_recurring_occurrences_transaction_owner_fkey FOREIGN KEY (transaction_id, user_id)
    REFERENCES public.finance_transactions (id, user_id) ON DELETE SET NULL (transaction_id),
  CONSTRAINT finance_recurring_occurrences_type_valid CHECK (type IN ('income', 'expense')),
  CONSTRAINT finance_recurring_occurrences_amount_minor_valid CHECK (
    amount_minor > 0 AND amount_minor <= 9007199254740991
  ),
  CONSTRAINT finance_recurring_occurrences_type_category_valid CHECK (
    (type = 'income' AND category IN ('salary', 'other'))
    OR
    (type = 'expense' AND category IN ('food', 'transport', 'shopping', 'bills', 'health', 'education', 'other'))
  ),
  CONSTRAINT finance_recurring_occurrences_status_valid CHECK (
    status IN ('pending', 'confirmed', 'skipped')
  ),
  CONSTRAINT finance_recurring_occurrences_resolution_consistent CHECK (
    (status = 'pending' AND resolved_at IS NULL AND transaction_id IS NULL)
    OR (status = 'skipped' AND resolved_at IS NOT NULL AND transaction_id IS NULL)
    OR (status = 'confirmed' AND resolved_at IS NOT NULL)
  ),
  CONSTRAINT finance_recurring_occurrences_rule_date_unique UNIQUE (rule_id, scheduled_date)
);

COMMENT ON TABLE public.finance_recurring_occurrences IS
  'Materialized due occurrences for recurring rules with immutable transaction snapshots and single-pending enforcement.';

-- 4. Indexes (including hard schema guarantee: at most 1 unresolved pending occurrence per rule)
CREATE UNIQUE INDEX IF NOT EXISTS finance_recurring_occurrences_one_pending_per_rule_idx
  ON public.finance_recurring_occurrences (rule_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS finance_recurring_rules_user_active_due_idx
  ON public.finance_recurring_rules (user_id, next_due_date)
  WHERE is_paused = false;

CREATE INDEX IF NOT EXISTS finance_recurring_rules_user_account_idx
  ON public.finance_recurring_rules (user_id, account_id);

CREATE INDEX IF NOT EXISTS finance_recurring_rules_account_owner_idx
  ON public.finance_recurring_rules (account_id, user_id);

CREATE INDEX IF NOT EXISTS finance_recurring_occurrences_user_status_date_idx
  ON public.finance_recurring_occurrences (user_id, status, scheduled_date DESC);

CREATE INDEX IF NOT EXISTS finance_recurring_occurrences_rule_owner_date_idx
  ON public.finance_recurring_occurrences (rule_id, user_id, scheduled_date DESC);

CREATE INDEX IF NOT EXISTS finance_recurring_occurrences_account_owner_idx
  ON public.finance_recurring_occurrences (account_id, user_id);

CREATE INDEX IF NOT EXISTS finance_recurring_occurrences_tx_owner_idx
  ON public.finance_recurring_occurrences (transaction_id, user_id)
  WHERE transaction_id IS NOT NULL;

-- 5. Enable Row Level Security
ALTER TABLE public.finance_recurring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_recurring_occurrences ENABLE ROW LEVEL SECURITY;

-- 6. Least-privilege table & column grants
--    - authenticated CANNOT insert or update next_due_date, user_id, id, created_at, updated_at (or account_id on update)
--    - authenticated receives SELECT ONLY on finance_recurring_occurrences
REVOKE ALL ON TABLE public.finance_recurring_rules FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.finance_recurring_rules TO authenticated;
GRANT INSERT (
  account_id,
  type,
  category,
  amount_minor,
  description,
  frequency,
  start_date,
  end_date,
  is_paused
) ON public.finance_recurring_rules TO authenticated;
GRANT UPDATE (
  type,
  category,
  amount_minor,
  description,
  frequency,
  start_date,
  end_date,
  is_paused
) ON public.finance_recurring_rules TO authenticated;
GRANT ALL ON TABLE public.finance_recurring_rules TO service_role;

REVOKE ALL ON TABLE public.finance_recurring_occurrences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.finance_recurring_occurrences TO authenticated;
GRANT ALL ON TABLE public.finance_recurring_occurrences TO service_role;

-- 7. RLS Policies
DROP POLICY IF EXISTS "Users can select own finance recurring rules" ON public.finance_recurring_rules;
CREATE POLICY "Users can select own finance recurring rules"
  ON public.finance_recurring_rules
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own finance recurring rules" ON public.finance_recurring_rules;
CREATE POLICY "Users can insert own finance recurring rules"
  ON public.finance_recurring_rules
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own finance recurring rules" ON public.finance_recurring_rules;
CREATE POLICY "Users can update own finance recurring rules"
  ON public.finance_recurring_rules
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own finance recurring rules" ON public.finance_recurring_rules;
CREATE POLICY "Users can delete own finance recurring rules"
  ON public.finance_recurring_rules
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can select own finance recurring occurrences" ON public.finance_recurring_occurrences;
CREATE POLICY "Users can select own finance recurring occurrences"
  ON public.finance_recurring_occurrences
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. Private internal helpers (EXECUTE revoked from PUBLIC, anon, authenticated)

-- 8a. Resolve authenticated user's local calendar date from profiles.timezone (safe fallback: Asia/Karachi)
CREATE OR REPLACE FUNCTION public.finance_resolve_user_local_date(p_user_id uuid)
RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_tz text;
  v_safe_tz text;
BEGIN
  SELECT p.timezone
  INTO v_raw_tz
  FROM public.profiles AS p
  WHERE p.id = p_user_id;

  IF v_raw_tz IS NOT NULL AND pg_catalog.char_length(pg_catalog.btrim(v_raw_tz)) > 0 THEN
    SELECT tz.name
    INTO v_safe_tz
    FROM pg_catalog.pg_timezone_names AS tz
    WHERE tz.name = pg_catalog.btrim(v_raw_tz)
    LIMIT 1;
  END IF;

  IF v_safe_tz IS NULL THEN
    v_safe_tz := 'Asia/Karachi';
  END IF;

  RETURN (pg_catalog.now() AT TIME ZONE v_safe_tz)::date;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_resolve_user_local_date(uuid) FROM PUBLIC, anon, authenticated;

-- 8b. O(1) cadence date stepper with monthly 29th/30th/31st anchor clamping
CREATE OR REPLACE FUNCTION public.finance_next_occurrence_on_or_after(
  p_start_date date,
  p_frequency text,
  p_min_date date
)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_days integer;
  v_weeks integer;
  v_anchor_day integer;
  v_months_diff integer;
  v_first_of_target date;
  v_last_day integer;
  v_candidate date;
BEGIN
  IF p_start_date IS NULL OR p_frequency IS NULL OR p_min_date IS NULL THEN
    RAISE EXCEPTION 'Invalid arguments for recurring date calculation'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_min_date <= p_start_date THEN
    RETURN p_start_date;
  END IF;

  IF p_frequency = 'daily' THEN
    RETURN p_min_date;
  ELSIF p_frequency = 'weekly' THEN
    v_days := p_min_date - p_start_date;
    v_weeks := (v_days + 6) / 7;
    RETURN p_start_date + (v_weeks * 7);
  ELSIF p_frequency = 'monthly' THEN
    v_anchor_day := EXTRACT(DAY FROM p_start_date)::integer;
    v_months_diff :=
      (EXTRACT(YEAR FROM p_min_date)::integer - EXTRACT(YEAR FROM p_start_date)::integer) * 12
      + (EXTRACT(MONTH FROM p_min_date)::integer - EXTRACT(MONTH FROM p_start_date)::integer);

    v_first_of_target := (
      pg_catalog.make_date(
        EXTRACT(YEAR FROM p_start_date)::integer,
        EXTRACT(MONTH FROM p_start_date)::integer,
        1
      ) + (v_months_diff * INTERVAL '1 month')
    )::date;

    v_last_day := EXTRACT(DAY FROM (v_first_of_target + INTERVAL '1 month - 1 day'))::integer;
    v_candidate := pg_catalog.make_date(
      EXTRACT(YEAR FROM v_first_of_target)::integer,
      EXTRACT(MONTH FROM v_first_of_target)::integer,
      LEAST(v_anchor_day, v_last_day)
    );

    IF v_candidate < p_min_date THEN
      v_first_of_target := (v_first_of_target + INTERVAL '1 month')::date;
      v_last_day := EXTRACT(DAY FROM (v_first_of_target + INTERVAL '1 month - 1 day'))::integer;
      v_candidate := pg_catalog.make_date(
        EXTRACT(YEAR FROM v_first_of_target)::integer,
        EXTRACT(MONTH FROM v_first_of_target)::integer,
        LEAST(v_anchor_day, v_last_day)
      );
    END IF;

    RETURN v_candidate;
  ELSE
    RAISE EXCEPTION 'Unsupported recurring frequency: %', p_frequency
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_next_occurrence_on_or_after(date, text, date) FROM PUBLIC, anon, authenticated;

-- 8c. Internal canonical-lock-ordered sync engine (single pending occurrence per rule)
CREATE OR REPLACE FUNCTION public._sync_finance_recurring_for_date(
  p_user_id uuid,
  p_local_today date
)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_locked_account_ids uuid[];
  v_rule RECORD;
  v_inserted_id uuid;
  v_next_date date;
  v_created_count integer := 0;
BEGIN
  IF p_user_id IS NULL OR p_local_today IS NULL THEN
    RAISE EXCEPTION 'Invalid arguments for recurring synchronization'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Level 1 (Canonical Lock Order): lock candidate accounts in UUID ASC order FOR SHARE
  SELECT pg_catalog.array_agg(locked.id ORDER BY locked.id ASC)
  INTO v_locked_account_ids
  FROM (
    SELECT a.id
    FROM public.finance_accounts AS a
    WHERE a.user_id = p_user_id
      AND a.id IN (
        SELECT r.account_id
        FROM public.finance_recurring_rules AS r
        WHERE r.user_id = p_user_id
          AND r.is_paused = false
          AND r.next_due_date <= p_local_today
          AND (r.end_date IS NULL OR r.next_due_date <= r.end_date)
      )
    ORDER BY a.id ASC
    FOR SHARE
  ) AS locked;

  IF v_locked_account_ids IS NULL OR pg_catalog.cardinality(v_locked_account_ids) = 0 THEN
    RETURN 0;
  END IF;

  -- Level 2 (Canonical Lock Order): lock eligible active rules in UUID ASC order FOR UPDATE OF r
  FOR v_rule IN
    SELECT r.*
    FROM public.finance_recurring_rules AS r
    INNER JOIN public.finance_accounts AS a
      ON a.id = r.account_id
     AND a.user_id = r.user_id
    WHERE r.user_id = p_user_id
      AND r.account_id = ANY(v_locked_account_ids)
      AND a.archived_at IS NULL
      AND r.is_paused = false
      AND r.next_due_date <= p_local_today
      AND (r.end_date IS NULL OR r.next_due_date <= r.end_date)
    ORDER BY r.id ASC
    FOR UPDATE OF r
  LOOP
    -- MVP Catch-Up Policy: at most ONE unresolved pending occurrence per rule
    IF EXISTS (
      SELECT 1
      FROM public.finance_recurring_occurrences AS o
      WHERE o.rule_id = v_rule.id
        AND o.user_id = p_user_id
        AND o.status = 'pending'
    ) THEN
      CONTINUE;
    END IF;

    -- Level 3: insert one immutable occurrence snapshot (duplicate-safe)
    v_inserted_id := NULL;
    INSERT INTO public.finance_recurring_occurrences (
      user_id,
      rule_id,
      account_id,
      type,
      category,
      amount_minor,
      description,
      scheduled_date,
      status
    )
    VALUES (
      p_user_id,
      v_rule.id,
      v_rule.account_id,
      v_rule.type,
      v_rule.category,
      v_rule.amount_minor,
      v_rule.description,
      v_rule.next_due_date,
      'pending'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_inserted_id;

    IF v_inserted_id IS NOT NULL THEN
      v_created_count := v_created_count + 1;
      v_next_date := public.finance_next_occurrence_on_or_after(
        v_rule.start_date,
        v_rule.frequency,
        v_rule.next_due_date + 1
      );

      UPDATE public.finance_recurring_rules
      SET next_due_date = v_next_date
      WHERE id = v_rule.id
        AND user_id = p_user_id;
    ELSIF EXISTS (
      SELECT 1
      FROM public.finance_recurring_occurrences AS o
      WHERE o.rule_id = v_rule.id
        AND o.user_id = p_user_id
        AND o.scheduled_date = v_rule.next_due_date
    ) THEN
      -- Scheduled date already materialized (e.g., confirmed/skipped); advance cursor safely
      v_next_date := public.finance_next_occurrence_on_or_after(
        v_rule.start_date,
        v_rule.frequency,
        v_rule.next_due_date + 1
      );

      UPDATE public.finance_recurring_rules
      SET next_due_date = v_next_date
      WHERE id = v_rule.id
        AND user_id = p_user_id;
    END IF;
  END LOOP;

  RETURN v_created_count;
END;
$$;

REVOKE ALL ON FUNCTION public._sync_finance_recurring_for_date(uuid, date) FROM PUBLIC, anon, authenticated;

-- 9. Public Narrowly Scoped SECURITY DEFINER RPCs (granted ONLY to authenticated)

-- 9a. Synchronize due recurring occurrences for the authenticated user (DB-computed local date)
CREATE OR REPLACE FUNCTION public.sync_due_finance_recurring_occurrences()
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_local_today date;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_local_today := public.finance_resolve_user_local_date(v_user_id);
  RETURN public._sync_finance_recurring_for_date(v_user_id, v_local_today);
END;
$$;

COMMENT ON FUNCTION public.sync_due_finance_recurring_occurrences() IS
  'Generates at most one pending occurrence snapshot per due active recurring rule for the authenticated user using profiles.timezone.';

REVOKE ALL ON FUNCTION public.sync_due_finance_recurring_occurrences() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_due_finance_recurring_occurrences() TO authenticated;

-- 9b. Idempotent occurrence confirmation (creates finance_transactions strictly from snapshot)
CREATE OR REPLACE FUNCTION public.confirm_finance_recurring_occurrence(p_occurrence_id uuid)
RETURNS TABLE (
  occurrence_id uuid,
  transaction_id uuid,
  status text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_account_id uuid;
  v_archived_at timestamptz;
  v_occ RECORD;
  v_tx_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_occurrence_id IS NULL THEN
    RAISE EXCEPTION 'Occurrence ID is required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Non-locking lookup to discover immutable snapshot account_id before acquiring canonical Level 1 lock
  SELECT o.account_id
  INTO v_account_id
  FROM public.finance_recurring_occurrences AS o
  WHERE o.id = p_occurrence_id
    AND o.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recurring occurrence not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  -- Level 1 (Canonical Lock Order): lock snapshot's account FOR SHARE
  SELECT a.archived_at
  INTO v_archived_at
  FROM public.finance_accounts AS a
  WHERE a.id = v_account_id
    AND a.user_id = v_user_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated account not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  -- Level 3 (Canonical Lock Order): lock target occurrence FOR UPDATE
  SELECT o.*
  INTO v_occ
  FROM public.finance_recurring_occurrences AS o
  WHERE o.id = p_occurrence_id
    AND o.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recurring occurrence not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  -- Idempotent return if already confirmed
  IF v_occ.status = 'confirmed' THEN
    RETURN QUERY SELECT v_occ.id, v_occ.transaction_id, v_occ.status;
    RETURN;
  END IF;

  IF v_occ.status = 'skipped' THEN
    RAISE EXCEPTION 'Skipped recurring occurrence cannot be confirmed'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot confirm recurring occurrence for an archived account'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Insert transaction exclusively from immutable occurrence snapshot
  INSERT INTO public.finance_transactions (
    user_id,
    account_id,
    type,
    amount_minor,
    category,
    transaction_date,
    description
  )
  VALUES (
    v_user_id,
    v_occ.account_id,
    v_occ.type,
    v_occ.amount_minor,
    v_occ.category,
    v_occ.scheduled_date,
    v_occ.description
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.finance_recurring_occurrences AS o
  SET status = 'confirmed',
      transaction_id = v_tx_id,
      resolved_at = pg_catalog.now()
  WHERE o.id = v_occ.id
    AND o.user_id = v_user_id;

  RETURN QUERY SELECT v_occ.id, v_tx_id, 'confirmed'::text;
END;
$$;

COMMENT ON FUNCTION public.confirm_finance_recurring_occurrence(uuid) IS
  'Idempotently confirms a pending recurring occurrence using its immutable snapshot and creates the linked finance_transactions row.';

REVOKE ALL ON FUNCTION public.confirm_finance_recurring_occurrence(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_finance_recurring_occurrence(uuid) TO authenticated;

-- 9c. Idempotent occurrence skip (allowed even if the account is archived)
CREATE OR REPLACE FUNCTION public.skip_finance_recurring_occurrence(p_occurrence_id uuid)
RETURNS TABLE (
  occurrence_id uuid,
  status text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_occ RECORD;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_occurrence_id IS NULL THEN
    RAISE EXCEPTION 'Occurrence ID is required'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Level 3 (Canonical Lock Order): lock target occurrence FOR UPDATE
  SELECT o.*
  INTO v_occ
  FROM public.finance_recurring_occurrences AS o
  WHERE o.id = p_occurrence_id
    AND o.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recurring occurrence not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_occ.status = 'skipped' THEN
    RETURN QUERY SELECT v_occ.id, v_occ.status;
    RETURN;
  END IF;

  IF v_occ.status = 'confirmed' THEN
    RAISE EXCEPTION 'Confirmed recurring occurrence cannot be skipped'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.finance_recurring_occurrences AS o
  SET status = 'skipped',
      resolved_at = pg_catalog.now()
  WHERE o.id = v_occ.id
    AND o.user_id = v_user_id;

  RETURN QUERY SELECT v_occ.id, 'skipped'::text;
END;
$$;

COMMENT ON FUNCTION public.skip_finance_recurring_occurrence(uuid) IS
  'Idempotently marks a pending recurring occurrence as skipped without creating a transaction.';

REVOKE ALL ON FUNCTION public.skip_finance_recurring_occurrence(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.skip_finance_recurring_occurrence(uuid) TO authenticated;

-- 10. Triggers on public.finance_recurring_rules, public.finance_accounts, and public.finance_recurring_occurrences

-- 10a. BEFORE INSERT on finance_recurring_rules (SECURITY DEFINER):
--      1. Verify auth.uid() IS NOT NULL AND NEW.user_id = auth.uid() BEFORE any helper/table access
--      2. Reject historical start_date (< user's local today)
--      3. Lock account FOR SHARE and reject archived accounts
--      4. Initialize next_due_date := start_date
CREATE OR REPLACE FUNCTION public.prepare_finance_recurring_rule()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_uid uuid;
  v_local_today date;
  v_archived_at timestamptz;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL OR NEW.user_id IS DISTINCT FROM v_caller_uid THEN
    RAISE EXCEPTION 'Authentication and matching user ownership required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_local_today := public.finance_resolve_user_local_date(v_caller_uid);
  IF NEW.start_date < v_local_today THEN
    RAISE EXCEPTION 'Recurring rule start_date must be today or in the future'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT a.archived_at
  INTO v_archived_at
  FROM public.finance_accounts AS a
  WHERE a.id = NEW.account_id
    AND a.user_id = v_caller_uid
  FOR SHARE;

  -- If not found, composite ownership FK rejects the insert.
  IF FOUND AND v_archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot create recurring rules for an archived account'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.next_due_date := NEW.start_date;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_finance_recurring_rule() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prepare_finance_recurring_rule ON public.finance_recurring_rules;
CREATE TRIGGER prepare_finance_recurring_rule
  BEFORE INSERT ON public.finance_recurring_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.prepare_finance_recurring_rule();

-- 10b. BEFORE UPDATE Trigger 01 (SECURITY INVOKER — zero custom GUCs!):
--      Rejects any direct modification of next_due_date unless current_user is the trusted function owner
CREATE OR REPLACE FUNCTION public.reject_direct_finance_recurring_next_due_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_trusted_owner name;
BEGIN
  SELECT pg_catalog.pg_get_userbyid(p.proowner)
  INTO v_trusted_owner
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = 'public.sync_due_finance_recurring_occurrences()'::pg_catalog.regprocedure;

  IF current_user IS DISTINCT FROM v_trusted_owner THEN
    RAISE EXCEPTION 'Direct modification of next_due_date is not permitted'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_direct_finance_recurring_next_due_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS "01_reject_direct_finance_recurring_next_due_update" ON public.finance_recurring_rules;
CREATE TRIGGER "01_reject_direct_finance_recurring_next_due_update"
  BEFORE UPDATE ON public.finance_recurring_rules
  FOR EACH ROW
  WHEN (NEW.next_due_date IS DISTINCT FROM OLD.next_due_date)
  EXECUTE FUNCTION public.reject_direct_finance_recurring_next_due_update();

-- 10c. BEFORE UPDATE Trigger 02 (SECURITY DEFINER):
--      1. Reject user_id and account_id changes
--      2. Verify auth.uid() IS NOT NULL AND OLD.user_id = auth.uid() BEFORE privileged operations
--      3. Handle pause/resume, expired rule extension (with/without occurrences), and schedule edits safely
CREATE OR REPLACE FUNCTION public.guard_finance_recurring_rule_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_uid uuid;
  v_local_today date;
  v_last_occ_date date;
  v_floor_date date;
  v_was_expired boolean;
  v_end_extended boolean;
  v_resumed boolean;
  v_schedule_changed boolean;
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Recurring rule ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.account_id IS DISTINCT FROM OLD.account_id THEN
    RAISE EXCEPTION 'Recurring rule account_id cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL OR OLD.user_id IS DISTINCT FROM v_caller_uid THEN
    RAISE EXCEPTION 'Authentication and matching rule ownership required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_resumed := (OLD.is_paused = true AND NEW.is_paused = false);
  v_schedule_changed := (
    NEW.frequency IS DISTINCT FROM OLD.frequency
    OR NEW.start_date IS DISTINCT FROM OLD.start_date
  );
  v_end_extended := (
    OLD.end_date IS NOT NULL
    AND (NEW.end_date IS NULL OR NEW.end_date > OLD.end_date)
  );

  -- Only run recalculation when user changes pause/resume, schedule, or extends end_date
  IF v_resumed OR v_schedule_changed OR v_end_extended THEN
    v_local_today := public.finance_resolve_user_local_date(OLD.user_id);

    IF NEW.start_date IS DISTINCT FROM OLD.start_date AND NEW.start_date < v_local_today THEN
      RAISE EXCEPTION 'Recurring rule start_date cannot be moved into the past'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT pg_catalog.max(o.scheduled_date)
    INTO v_last_occ_date
    FROM public.finance_recurring_occurrences AS o
    WHERE o.rule_id = OLD.id
      AND o.user_id = OLD.user_id;

    v_was_expired := (
      OLD.end_date IS NOT NULL
      AND (OLD.end_date < v_local_today OR OLD.next_due_date > OLD.end_date)
    );

    IF v_was_expired AND v_end_extended THEN
      -- Forward-only resumption for expired rules (with or without historical occurrences)
      v_floor_date := GREATEST(
        v_local_today,
        NEW.start_date,
        COALESCE(v_last_occ_date + 1, NEW.start_date)
      );
      NEW.next_due_date := public.finance_next_occurrence_on_or_after(
        NEW.start_date,
        NEW.frequency,
        v_floor_date
      );
    ELSIF v_schedule_changed THEN
      v_floor_date := GREATEST(
        v_local_today,
        NEW.start_date,
        COALESCE(v_last_occ_date + 1, NEW.start_date)
      );
      NEW.next_due_date := public.finance_next_occurrence_on_or_after(
        NEW.start_date,
        NEW.frequency,
        v_floor_date
      );
    ELSIF v_resumed THEN
      IF OLD.next_due_date < v_local_today THEN
        v_floor_date := GREATEST(
          v_local_today,
          NEW.start_date,
          COALESCE(v_last_occ_date + 1, NEW.start_date)
        );
        NEW.next_due_date := public.finance_next_occurrence_on_or_after(
          NEW.start_date,
          NEW.frequency,
          v_floor_date
        );
      END IF;
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_finance_recurring_rule_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS "02_guard_finance_recurring_rule_update" ON public.finance_recurring_rules;
CREATE TRIGGER "02_guard_finance_recurring_rule_update"
  BEFORE UPDATE ON public.finance_recurring_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_finance_recurring_rule_update();

-- 10d. AFTER UPDATE on finance_accounts (SECURITY DEFINER):
--      When an archived account is restored, fast-forward overdue non-paused rules in canonical lock order
CREATE OR REPLACE FUNCTION public.handle_finance_account_restore_recurring()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_uid uuid;
  v_local_today date;
  v_rule RECORD;
  v_last_occ_date date;
  v_floor_date date;
  v_next_date date;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL OR NEW.user_id IS DISTINCT FROM v_caller_uid THEN
    RAISE EXCEPTION 'Authentication and matching account ownership required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_local_today := public.finance_resolve_user_local_date(NEW.user_id);

  -- Level 1 lock on finance_accounts (NEW.id) is already held by the enclosing UPDATE.
  -- Level 2 (Canonical Lock Order): lock non-paused overdue rules in UUID ASC order FOR UPDATE.
  FOR v_rule IN
    SELECT r.*
    FROM public.finance_recurring_rules AS r
    WHERE r.account_id = NEW.id
      AND r.user_id = NEW.user_id
      AND r.is_paused = false
      AND r.next_due_date < v_local_today
      AND (r.end_date IS NULL OR r.end_date >= v_local_today)
    ORDER BY r.id ASC
    FOR UPDATE OF r
  LOOP
    SELECT pg_catalog.max(o.scheduled_date)
    INTO v_last_occ_date
    FROM public.finance_recurring_occurrences AS o
    WHERE o.rule_id = v_rule.id
      AND o.user_id = NEW.user_id;

    v_floor_date := GREATEST(
      v_local_today,
      v_rule.start_date,
      COALESCE(v_last_occ_date + 1, v_rule.start_date)
    );
    v_next_date := public.finance_next_occurrence_on_or_after(
      v_rule.start_date,
      v_rule.frequency,
      v_floor_date
    );

    UPDATE public.finance_recurring_rules
    SET next_due_date = v_next_date
    WHERE id = v_rule.id
      AND user_id = NEW.user_id;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_finance_account_restore_recurring() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS handle_finance_account_restore_recurring ON public.finance_accounts;
CREATE TRIGGER handle_finance_account_restore_recurring
  AFTER UPDATE ON public.finance_accounts
  FOR EACH ROW
  WHEN (OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL)
  EXECUTE FUNCTION public.handle_finance_account_restore_recurring();

-- 10e. BEFORE UPDATE on finance_recurring_occurrences (SECURITY INVOKER):
--      Enforces strict immutability of snapshot columns after generation
CREATE OR REPLACE FUNCTION public.guard_finance_recurring_occurrence_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.rule_id IS DISTINCT FROM OLD.rule_id
     OR NEW.account_id IS DISTINCT FROM OLD.account_id
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.category IS DISTINCT FROM OLD.category
     OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date THEN
    RAISE EXCEPTION 'Recurring occurrence snapshot fields are immutable'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_finance_recurring_occurrence_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_finance_recurring_occurrence_update ON public.finance_recurring_occurrences;
CREATE TRIGGER guard_finance_recurring_occurrence_update
  BEFORE UPDATE ON public.finance_recurring_occurrences
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_finance_recurring_occurrence_update();
