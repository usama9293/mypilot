-- Migration: Create public.ai_conversations, public.ai_messages, public.ai_daily_usage, and atomic consume_ai_daily_quota() RPC
-- Milestone: M6-1A AI Assistant database foundation

-- 1. Create public.ai_conversations table
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New conversation',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ai_conversations_id_user_id_unique UNIQUE (id, user_id),
  CONSTRAINT ai_conversations_title_valid CHECK (
    title = btrim(title) AND char_length(title) BETWEEN 1 AND 120
  )
);

COMMENT ON TABLE public.ai_conversations IS 'User AI assistant conversation threads for MyPilot.';

-- 2. Create public.ai_messages table (append-only for authenticated users)
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL,
  role text NOT NULL,
  content text NOT NULL,
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ai_messages_conversation_owner_fkey FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.ai_conversations (id, user_id) ON DELETE CASCADE,
  CONSTRAINT ai_messages_role_valid CHECK (
    role IN ('user', 'assistant')
  ),
  CONSTRAINT ai_messages_content_valid CHECK (
    char_length(btrim(content)) > 0 AND char_length(content) <= 16000
  ),
  CONSTRAINT ai_messages_model_valid CHECK (
    model IS NULL OR (model = btrim(model) AND char_length(model) BETWEEN 1 AND 100)
  ),
  CONSTRAINT ai_messages_prompt_tokens_valid CHECK (
    prompt_tokens IS NULL OR (prompt_tokens BETWEEN 0 AND 10000000)
  ),
  CONSTRAINT ai_messages_completion_tokens_valid CHECK (
    completion_tokens IS NULL OR (completion_tokens BETWEEN 0 AND 10000000)
  )
);

COMMENT ON TABLE public.ai_messages IS 'Append-only AI assistant chat messages scoped to user conversations in MyPilot.';

-- 3. Create public.ai_daily_usage table (managed atomically by consume_ai_daily_quota())
CREATE TABLE IF NOT EXISTS public.ai_daily_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  request_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (user_id, usage_date),
  CONSTRAINT ai_daily_usage_request_count_valid CHECK (
    request_count BETWEEN 0 AND 1000000
  )
);

COMMENT ON TABLE public.ai_daily_usage IS 'Per-user local-day AI request counters for enforcing profiles.ai_daily_limit.';

-- 4. Indexes for conversation lists, chronological threads, and composite FK cascades
CREATE INDEX IF NOT EXISTS ai_conversations_user_id_active_updated_idx
  ON public.ai_conversations (user_id, updated_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS ai_conversations_user_id_updated_idx
  ON public.ai_conversations (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS ai_messages_user_id_conv_created_idx
  ON public.ai_messages (user_id, conversation_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS ai_messages_conv_owner_idx
  ON public.ai_messages (conversation_id, user_id);

-- 5. Enable Row Level Security on all three tables
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_daily_usage ENABLE ROW LEVEL SECURITY;

-- 6. Narrow least-privilege table and column grants
-- 6a. public.ai_conversations: protect id, user_id, created_at, updated_at
REVOKE ALL ON TABLE public.ai_conversations FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.ai_conversations TO authenticated;
GRANT INSERT (
  title,
  archived_at
) ON public.ai_conversations TO authenticated;
GRANT UPDATE (
  title,
  archived_at
) ON public.ai_conversations TO authenticated;
GRANT ALL ON TABLE public.ai_conversations TO service_role;

-- 6b. public.ai_messages: strictly append-only for authenticated (SELECT + controlled INSERT only; no UPDATE or DELETE)
REVOKE ALL ON TABLE public.ai_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_messages TO authenticated;
GRANT INSERT (
  conversation_id,
  role,
  content,
  model,
  prompt_tokens,
  completion_tokens
) ON public.ai_messages TO authenticated;
GRANT ALL ON TABLE public.ai_messages TO service_role;

-- 6c. public.ai_daily_usage: read-only for authenticated; writes happen only via consume_ai_daily_quota() or service_role
REVOKE ALL ON TABLE public.ai_daily_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ai_daily_usage TO authenticated;
GRANT ALL ON TABLE public.ai_daily_usage TO service_role;

-- 7. RLS Policies
-- 7a. public.ai_conversations
DROP POLICY IF EXISTS "Users can select own ai conversations" ON public.ai_conversations;
CREATE POLICY "Users can select own ai conversations"
  ON public.ai_conversations
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own ai conversations" ON public.ai_conversations;
CREATE POLICY "Users can insert own ai conversations"
  ON public.ai_conversations
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own ai conversations" ON public.ai_conversations;
CREATE POLICY "Users can update own ai conversations"
  ON public.ai_conversations
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own ai conversations" ON public.ai_conversations;
CREATE POLICY "Users can delete own ai conversations"
  ON public.ai_conversations
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 7b. public.ai_messages (append-only: SELECT and INSERT only)
DROP POLICY IF EXISTS "Users can select own ai messages" ON public.ai_messages;
CREATE POLICY "Users can select own ai messages"
  ON public.ai_messages
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own ai messages" ON public.ai_messages;
CREATE POLICY "Users can insert own ai messages"
  ON public.ai_messages
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 7c. public.ai_daily_usage (read-only for authenticated)
DROP POLICY IF EXISTS "Users can select own ai daily usage" ON public.ai_daily_usage;
CREATE POLICY "Users can select own ai daily usage"
  ON public.ai_daily_usage
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. Integrity & updated_at trigger for public.ai_conversations (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.set_ai_conversations_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'AI conversation ownership cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_ai_conversations_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS set_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER set_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_ai_conversations_updated_at();

-- 8b. Advance parent ai_conversations.updated_at when a new message is appended (SECURITY INVOKER)
-- Uses an authorized non-key column no-op (SET title = c.title) so authenticated does not need
-- direct UPDATE privilege on updated_at; set_ai_conversations_updated_at() sets updated_at := now(),
-- and PostgreSQL acquires FOR NO KEY UPDATE (compatible with the FK's FOR KEY SHARE lock).
CREATE OR REPLACE FUNCTION public.touch_ai_conversation_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  UPDATE public.ai_conversations AS c
  SET title = c.title
  WHERE c.id = NEW.conversation_id
    AND c.user_id = NEW.user_id;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_ai_conversation_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS touch_ai_conversation_updated_at ON public.ai_messages;
CREATE TRIGGER touch_ai_conversation_updated_at
  AFTER INSERT ON public.ai_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_ai_conversation_updated_at();

-- 9. Atomic daily quota consumption RPC (SECURITY DEFINER required because ai_daily_usage grants SELECT-only to authenticated)
CREATE OR REPLACE FUNCTION public.consume_ai_daily_quota()
RETURNS TABLE (
  allowed boolean,
  used_count integer,
  daily_limit integer,
  remaining_count integer,
  usage_date date
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_raw_tz text;
  v_safe_tz text;
  v_daily_limit integer;
  v_usage_date date;
  v_current_count integer;
  v_new_count integer;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to consume AI quota'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT p.timezone, p.ai_daily_limit
  INTO v_raw_tz, v_daily_limit
  FROM public.profiles AS p
  WHERE p.id = v_user_id;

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

  IF v_daily_limit IS NULL THEN
    v_daily_limit := 100;
  END IF;

  v_usage_date := (pg_catalog.now() AT TIME ZONE v_safe_tz)::date;

  IF v_daily_limit <= 0 THEN
    RETURN QUERY
    SELECT false, 0, 0, 0, v_usage_date;
    RETURN;
  END IF;

  -- Ensure today's usage row exists without failing on concurrent first requests
  INSERT INTO public.ai_daily_usage (user_id, usage_date, request_count)
  VALUES (v_user_id, v_usage_date, 0)
  ON CONFLICT ON CONSTRAINT ai_daily_usage_pkey DO NOTHING;

  -- Exclusively lock the user's daily row to serialize concurrent quota requests
  SELECT u.request_count
  INTO v_current_count
  FROM public.ai_daily_usage AS u
  WHERE u.user_id = v_user_id
    AND u.usage_date = v_usage_date
  FOR UPDATE;

  IF v_current_count >= v_daily_limit THEN
    RETURN QUERY
    SELECT false, v_current_count, v_daily_limit, 0, v_usage_date;
    RETURN;
  END IF;

  UPDATE public.ai_daily_usage AS u
  SET request_count = u.request_count + 1,
      updated_at = pg_catalog.now()
  WHERE u.user_id = v_user_id
    AND u.usage_date = v_usage_date
  RETURNING u.request_count INTO v_new_count;

  RETURN QUERY
  SELECT
    true,
    v_new_count,
    v_daily_limit,
    GREATEST(0, v_daily_limit - v_new_count),
    v_usage_date;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_daily_quota() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_daily_quota() TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_daily_quota() TO service_role;
