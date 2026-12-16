-- Migration: Create public.learning_items and public.learning_sessions tables, indexes, RLS policies, and progress sync triggers
-- Milestone: Learning module Step 1A database foundation

-- 1. Create public.learning_items table
CREATE TABLE IF NOT EXISTS public.learning_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  item_type text NOT NULL,
  status text NOT NULL DEFAULT 'planned',
  unit_label text NOT NULL DEFAULT 'lessons',
  total_units integer,
  completed_units integer NOT NULL DEFAULT 0,
  target_date date,
  resource_url text,
  notes text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT learning_items_id_user_id_unique UNIQUE (id, user_id),
  CONSTRAINT learning_items_title_valid CHECK (
    title = btrim(title) AND char_length(title) BETWEEN 1 AND 200
  ),
  CONSTRAINT learning_items_type_valid CHECK (
    item_type IN ('course', 'book', 'skill', 'other')
  ),
  CONSTRAINT learning_items_status_valid CHECK (
    status IN ('planned', 'active', 'paused', 'completed')
  ),
  CONSTRAINT learning_items_unit_label_valid CHECK (
    unit_label = btrim(unit_label) AND char_length(unit_label) BETWEEN 1 AND 40
  ),
  CONSTRAINT learning_items_total_units_valid CHECK (
    total_units IS NULL OR (total_units > 0 AND total_units <= 1000000)
  ),
  CONSTRAINT learning_items_completed_units_valid CHECK (
    completed_units BETWEEN 0 AND 10000000
  ),
  CONSTRAINT learning_items_resource_url_valid CHECK (
    resource_url IS NULL
    OR (
      resource_url = btrim(resource_url)
      AND char_length(resource_url) BETWEEN 1 AND 2048
      AND resource_url ~* '^https?://[^[:space:]]+$'
    )
  ),
  CONSTRAINT learning_items_notes_length CHECK (
    notes IS NULL OR char_length(notes) <= 5000
  )
);

COMMENT ON TABLE public.learning_items IS 'User learning items (courses, books, skills, and other study goals) for the MyPilot Learning module.';

-- 2. Create public.learning_sessions table
CREATE TABLE IF NOT EXISTS public.learning_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  learning_item_id uuid NOT NULL,
  session_date date NOT NULL,
  minutes integer NOT NULL,
  units_completed integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT learning_sessions_item_owner_fkey FOREIGN KEY (learning_item_id, user_id)
    REFERENCES public.learning_items (id, user_id) ON DELETE CASCADE,
  CONSTRAINT learning_sessions_minutes_valid CHECK (
    minutes BETWEEN 1 AND 1440
  ),
  CONSTRAINT learning_sessions_units_completed_valid CHECK (
    units_completed BETWEEN 0 AND 100000
  ),
  CONSTRAINT learning_sessions_notes_length CHECK (
    notes IS NULL OR char_length(notes) <= 2000
  )
);

COMMENT ON TABLE public.learning_sessions IS 'Study session logs linked to user learning items in MyPilot.';

-- 3. Indexes for filtering, sorting, session timelines, and composite FK cascades
CREATE INDEX IF NOT EXISTS learning_items_user_id_status_sort_idx
  ON public.learning_items (user_id, status, sort_order, created_at DESC);

CREATE INDEX IF NOT EXISTS learning_items_user_id_target_date_idx
  ON public.learning_items (user_id, target_date)
  WHERE target_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS learning_sessions_user_id_item_date_idx
  ON public.learning_sessions (user_id, learning_item_id, session_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS learning_sessions_item_owner_idx
  ON public.learning_sessions (learning_item_id, user_id);

-- 4. Enable Row Level Security on both tables
ALTER TABLE public.learning_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_sessions ENABLE ROW LEVEL SECURITY;

-- 5. Restrict privileges on public.learning_items (least privilege; protect id/user_id/timestamps)
REVOKE ALL ON TABLE public.learning_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.learning_items TO authenticated;
GRANT INSERT (
  title,
  item_type,
  status,
  unit_label,
  total_units,
  completed_units,
  target_date,
  resource_url,
  notes,
  sort_order
) ON public.learning_items TO authenticated;
GRANT UPDATE (
  title,
  item_type,
  status,
  unit_label,
  total_units,
  completed_units,
  target_date,
  resource_url,
  notes,
  sort_order
) ON public.learning_items TO authenticated;
GRANT ALL ON TABLE public.learning_items TO service_role;

-- 6. Restrict privileges on public.learning_sessions (least privilege; protect id/user_id/timestamps and immutable learning_item_id)
REVOKE ALL ON TABLE public.learning_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.learning_sessions TO authenticated;
GRANT INSERT (
  learning_item_id,
  session_date,
  minutes,
  units_completed,
  notes
) ON public.learning_sessions TO authenticated;
GRANT UPDATE (
  session_date,
  minutes,
  units_completed,
  notes
) ON public.learning_sessions TO authenticated;
GRANT ALL ON TABLE public.learning_sessions TO service_role;

-- 7. RLS Policies for public.learning_items
DROP POLICY IF EXISTS "Users can select own learning items" ON public.learning_items;
CREATE POLICY "Users can select own learning items"
  ON public.learning_items
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own learning items" ON public.learning_items;
CREATE POLICY "Users can insert own learning items"
  ON public.learning_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own learning items" ON public.learning_items;
CREATE POLICY "Users can update own learning items"
  ON public.learning_items
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own learning items" ON public.learning_items;
CREATE POLICY "Users can delete own learning items"
  ON public.learning_items
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. RLS Policies for public.learning_sessions
DROP POLICY IF EXISTS "Users can select own learning sessions" ON public.learning_sessions;
CREATE POLICY "Users can select own learning sessions"
  ON public.learning_sessions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own learning sessions" ON public.learning_sessions;
CREATE POLICY "Users can insert own learning sessions"
  ON public.learning_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own learning sessions" ON public.learning_sessions;
CREATE POLICY "Users can update own learning sessions"
  ON public.learning_sessions
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own learning sessions" ON public.learning_sessions;
CREATE POLICY "Users can delete own learning sessions"
  ON public.learning_sessions
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 9. Integrity & updated_at trigger for public.learning_items
CREATE OR REPLACE FUNCTION public.set_learning_items_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Learning item ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_learning_items_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_learning_items_updated_at ON public.learning_items;
CREATE TRIGGER set_learning_items_updated_at
  BEFORE UPDATE ON public.learning_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_learning_items_updated_at();

-- 10. Integrity & updated_at trigger for public.learning_sessions
CREATE OR REPLACE FUNCTION public.set_learning_sessions_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.learning_item_id IS DISTINCT FROM OLD.learning_item_id THEN
    RAISE EXCEPTION 'Learning session learning_item_id cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Learning session ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_learning_sessions_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_learning_sessions_updated_at ON public.learning_sessions;
CREATE TRIGGER set_learning_sessions_updated_at
  BEFORE UPDATE ON public.learning_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_learning_sessions_updated_at();

-- 11. Automatically synchronize learning_items.completed_units from study session changes (Option A: delta-based)
-- Locks the parent learning_items row with FOR NO KEY UPDATE before updating completed_units.
-- FOR NO KEY UPDATE serializes all concurrent progress/item updates (and conflicts with parent DELETE),
-- while remaining compatible with FOR KEY SHARE acquired by FK checks (preventing lock-upgrade deadlocks
-- even in multi-statement transactions mixing zero-unit and positive-unit session inserts).
CREATE OR REPLACE FUNCTION public.sync_learning_item_progress()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_delta bigint;
  v_item_id uuid;
  v_user_id uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.units_completed IS NULL OR NEW.units_completed <= 0 THEN
      RETURN NEW;
    END IF;
    v_delta := NEW.units_completed::bigint;
    v_item_id := NEW.learning_item_id;
    v_user_id := NEW.user_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.learning_item_id IS DISTINCT FROM OLD.learning_item_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RETURN NEW;
    END IF;
    IF NEW.units_completed IS NULL OR NEW.units_completed < 0 THEN
      RETURN NEW;
    END IF;
    v_delta := NEW.units_completed::bigint - OLD.units_completed::bigint;
    IF v_delta = 0 THEN
      RETURN NEW;
    END IF;
    v_item_id := NEW.learning_item_id;
    v_user_id := NEW.user_id;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.units_completed IS NULL OR OLD.units_completed <= 0 THEN
      RETURN OLD;
    END IF;
    v_delta := -OLD.units_completed::bigint;
    v_item_id := OLD.learning_item_id;
    v_user_id := OLD.user_id;
  ELSE
    RETURN NULL;
  END IF;

  PERFORM 1
  FROM public.learning_items AS li
  WHERE li.id = v_item_id
    AND li.user_id = v_user_id
  FOR NO KEY UPDATE;

  IF FOUND THEN
    UPDATE public.learning_items
    SET completed_units = GREATEST(0::bigint, completed_units::bigint + v_delta)::integer
    WHERE id = v_item_id
      AND user_id = v_user_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_learning_item_progress() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sync_learning_item_progress ON public.learning_sessions;
CREATE TRIGGER sync_learning_item_progress
  BEFORE INSERT OR UPDATE OR DELETE ON public.learning_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_learning_item_progress();
