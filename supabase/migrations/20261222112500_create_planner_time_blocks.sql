-- Migration: Create public.planner_time_blocks table, index, RLS policies, column grants, and updated_at trigger
-- Milestone: Calendar & Planner Phase 2, Step 1 — Time Blocks database foundation

-- 1. Create public.planner_time_blocks table
-- Dates and times are stored as wall-clock local calendar dates and minutes from midnight (0..1440)
-- so planned blocks do not shift across daylight saving time transitions.
CREATE TABLE IF NOT EXISTS public.planner_time_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  block_date date NOT NULL,
  start_minutes smallint NOT NULL,
  end_minutes smallint NOT NULL,
  category text NOT NULL DEFAULT 'focus',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT planner_time_blocks_title_valid CHECK (
    title = btrim(title) AND char_length(title) BETWEEN 1 AND 160
  ),
  CONSTRAINT planner_time_blocks_start_minutes_valid CHECK (
    start_minutes BETWEEN 0 AND 1439
  ),
  CONSTRAINT planner_time_blocks_end_minutes_valid CHECK (
    end_minutes BETWEEN 1 AND 1440
  ),
  CONSTRAINT planner_time_blocks_time_range_valid CHECK (
    end_minutes > start_minutes
  ),
  CONSTRAINT planner_time_blocks_category_valid CHECK (
    category IN ('focus', 'task', 'habit', 'learning', 'personal')
  ),
  CONSTRAINT planner_time_blocks_notes_length CHECK (
    notes IS NULL OR char_length(notes) <= 2000
  )
);

COMMENT ON TABLE public.planner_time_blocks IS 'User-planned wall-clock time blocks for the MyPilot Calendar & Planner module.';

-- 2. Index for user-scoped date-range and chronological queries
CREATE INDEX IF NOT EXISTS planner_time_blocks_user_id_date_start_idx
  ON public.planner_time_blocks (user_id, block_date, start_minutes);

-- 3. Enable Row Level Security
ALTER TABLE public.planner_time_blocks ENABLE ROW LEVEL SECURITY;

-- 4. Least-privilege table and column grants (protect id, user_id, created_at, updated_at)
REVOKE ALL ON TABLE public.planner_time_blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.planner_time_blocks TO authenticated;
GRANT INSERT (
  title,
  block_date,
  start_minutes,
  end_minutes,
  category,
  notes
) ON TABLE public.planner_time_blocks TO authenticated;
GRANT UPDATE (
  title,
  block_date,
  start_minutes,
  end_minutes,
  category,
  notes
) ON TABLE public.planner_time_blocks TO authenticated;
GRANT ALL ON TABLE public.planner_time_blocks TO service_role;

-- 5. RLS Policies: users can only access and manage their own time blocks
DROP POLICY IF EXISTS "Users can select own planner time blocks" ON public.planner_time_blocks;
CREATE POLICY "Users can select own planner time blocks"
  ON public.planner_time_blocks
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own planner time blocks" ON public.planner_time_blocks;
CREATE POLICY "Users can insert own planner time blocks"
  ON public.planner_time_blocks
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own planner time blocks" ON public.planner_time_blocks;
CREATE POLICY "Users can update own planner time blocks"
  ON public.planner_time_blocks
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own planner time blocks" ON public.planner_time_blocks;
CREATE POLICY "Users can delete own planner time blocks"
  ON public.planner_time_blocks
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 6. Keep updated_at current on time block updates
CREATE OR REPLACE FUNCTION public.set_planner_time_blocks_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_planner_time_blocks_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_planner_time_blocks_updated_at ON public.planner_time_blocks;
CREATE TRIGGER set_planner_time_blocks_updated_at
  BEFORE UPDATE ON public.planner_time_blocks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_planner_time_blocks_updated_at();
