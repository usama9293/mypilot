-- Migration: Create public.tasks table, indexes, RLS policies, and updated_at trigger
-- Milestone: Tasks module foundation (initial version, no subtasks)

-- 1. Create public.tasks table
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  notes text,
  status text NOT NULL DEFAULT 'todo',
  priority smallint NOT NULL DEFAULT 3,
  due_date date,
  completed_at timestamptz,
  source text NOT NULL DEFAULT 'manual',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT tasks_title_not_empty CHECK (char_length(btrim(title)) > 0),
  CONSTRAINT tasks_status_valid CHECK (status IN ('todo', 'in_progress', 'done', 'archived')),
  CONSTRAINT tasks_priority_range CHECK (priority BETWEEN 1 AND 4),
  CONSTRAINT tasks_source_valid CHECK (source IN ('manual', 'ai'))
);

COMMENT ON TABLE public.tasks IS 'User tasks for the MyPilot Tasks module.';

-- 2. Indexes for ownership, status, and due-date queries
CREATE INDEX IF NOT EXISTS tasks_user_id_idx
  ON public.tasks (user_id);

CREATE INDEX IF NOT EXISTS tasks_user_id_status_idx
  ON public.tasks (user_id, status);

CREATE INDEX IF NOT EXISTS tasks_user_id_due_date_idx
  ON public.tasks (user_id, due_date);

-- 3. Enable Row Level Security
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- 4. Restrict privileges (principle of least privilege; prevent changing ownership/id/created_at)
REVOKE ALL ON TABLE public.tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.tasks TO authenticated;
GRANT INSERT (
  title,
  notes,
  status,
  priority,
  due_date,
  completed_at,
  source,
  sort_order
) ON public.tasks TO authenticated;
GRANT UPDATE (title, notes, status, priority, due_date, completed_at, source, sort_order) ON TABLE public.tasks TO authenticated;
GRANT ALL ON TABLE public.tasks TO service_role;

-- 5. RLS Policies: users can only access and manage their own tasks
DROP POLICY IF EXISTS "Users can select own tasks" ON public.tasks;
CREATE POLICY "Users can select own tasks"
  ON public.tasks
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own tasks" ON public.tasks;
CREATE POLICY "Users can insert own tasks"
  ON public.tasks
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own tasks" ON public.tasks;
CREATE POLICY "Users can update own tasks"
  ON public.tasks
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own tasks" ON public.tasks;
CREATE POLICY "Users can delete own tasks"
  ON public.tasks
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 6. Keep updated_at current on task updates
CREATE OR REPLACE FUNCTION public.set_tasks_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_tasks_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_tasks_updated_at ON public.tasks;
CREATE TRIGGER set_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_tasks_updated_at();
