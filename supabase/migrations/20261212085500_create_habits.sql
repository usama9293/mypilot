-- Migration: Create public.habits and public.habit_logs tables, indexes, RLS policies, and updated_at trigger
-- Milestone: Habits module database foundation

-- 1. Create public.habits table
CREATE TABLE IF NOT EXISTS public.habits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  frequency text NOT NULL DEFAULT 'daily',
  target_count smallint NOT NULL DEFAULT 1,
  days_of_week smallint[],
  color text,
  archived_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT habits_id_user_id_unique UNIQUE (id, user_id),
  CONSTRAINT habits_name_not_empty CHECK (char_length(btrim(name)) > 0),
  CONSTRAINT habits_frequency_valid CHECK (frequency IN ('daily', 'weekly')),
  CONSTRAINT habits_target_count_positive CHECK (target_count > 0),
  CONSTRAINT habits_days_of_week_valid CHECK (
    days_of_week IS NULL
    OR (
      cardinality(days_of_week) BETWEEN 1 AND 7
      AND array_position(days_of_week, NULL) IS NULL
      AND days_of_week <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::smallint[]
    )
  ),
  CONSTRAINT habits_color_not_empty CHECK (color IS NULL OR char_length(btrim(color)) > 0)
);

COMMENT ON TABLE public.habits IS 'User habits for the MyPilot Habits module.';

-- 2. Create public.habit_logs table
CREATE TABLE IF NOT EXISTS public.habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  habit_id uuid NOT NULL,
  log_date date NOT NULL,
  count smallint NOT NULL DEFAULT 1,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT habit_logs_habit_id_log_date_unique UNIQUE (habit_id, log_date),
  CONSTRAINT habit_logs_habit_owner_fkey FOREIGN KEY (habit_id, user_id)
    REFERENCES public.habits (id, user_id) ON DELETE CASCADE,
  CONSTRAINT habit_logs_count_positive CHECK (count > 0)
);

COMMENT ON TABLE public.habit_logs IS 'Daily check-in logs for user habits in MyPilot.';

-- 3. Indexes for ownership, sorting, date-range queries, and FK cascades
CREATE INDEX IF NOT EXISTS habits_user_id_idx
  ON public.habits (user_id);

CREATE INDEX IF NOT EXISTS habits_user_id_active_sort_idx
  ON public.habits (user_id, sort_order)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS habit_logs_user_id_log_date_idx
  ON public.habit_logs (user_id, log_date DESC);

CREATE INDEX IF NOT EXISTS habit_logs_habit_id_user_id_idx
  ON public.habit_logs (habit_id, user_id);

-- 4. Enable Row Level Security on both tables
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;

-- 5. Restrict privileges on public.habits (least privilege; prevent ownership/id/timestamp tampering)
REVOKE ALL ON TABLE public.habits FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.habits TO authenticated;
GRANT INSERT (
  name,
  description,
  frequency,
  target_count,
  days_of_week,
  color,
  archived_at,
  sort_order
) ON public.habits TO authenticated;
GRANT UPDATE (
  name,
  description,
  frequency,
  target_count,
  days_of_week,
  color,
  archived_at,
  sort_order
) ON public.habits TO authenticated;
GRANT ALL ON TABLE public.habits TO service_role;

-- 6. Restrict privileges on public.habit_logs (least privilege; prevent ownership/habit_id/id/timestamp tampering)
REVOKE ALL ON TABLE public.habit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.habit_logs TO authenticated;
GRANT INSERT (
  habit_id,
  log_date,
  count,
  note
) ON public.habit_logs TO authenticated;
GRANT UPDATE (
  count,
  note
) ON public.habit_logs TO authenticated;
GRANT ALL ON TABLE public.habit_logs TO service_role;

-- 7. RLS Policies for public.habits
DROP POLICY IF EXISTS "Users can select own habits" ON public.habits;
CREATE POLICY "Users can select own habits"
  ON public.habits
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own habits" ON public.habits;
CREATE POLICY "Users can insert own habits"
  ON public.habits
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own habits" ON public.habits;
CREATE POLICY "Users can update own habits"
  ON public.habits
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own habits" ON public.habits;
CREATE POLICY "Users can delete own habits"
  ON public.habits
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. RLS Policies for public.habit_logs
DROP POLICY IF EXISTS "Users can select own habit logs" ON public.habit_logs;
CREATE POLICY "Users can select own habit logs"
  ON public.habit_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own habit logs" ON public.habit_logs;
CREATE POLICY "Users can insert own habit logs"
  ON public.habit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own habit logs" ON public.habit_logs;
CREATE POLICY "Users can update own habit logs"
  ON public.habit_logs
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own habit logs" ON public.habit_logs;
CREATE POLICY "Users can delete own habit logs"
  ON public.habit_logs
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 9. Keep updated_at current on habit updates
CREATE OR REPLACE FUNCTION public.set_habits_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_habits_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_habits_updated_at ON public.habits;
CREATE TRIGGER set_habits_updated_at
  BEFORE UPDATE ON public.habits
  FOR EACH ROW
  EXECUTE FUNCTION public.set_habits_updated_at();
