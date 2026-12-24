DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 049.';
  END IF;
  IF to_regclass('public.style_orders') IS NULL
     OR to_regclass('public.milestone_definitions') IS NULL
     OR to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'Style orders, milestone definitions, and profiles must exist before migration 049.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.style_milestone_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  style_order_id uuid NOT NULL,
  milestone_definition_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked')),
  completed_on date,
  assignee_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, style_order_id, milestone_definition_id),
  FOREIGN KEY (company_id, milestone_definition_id)
    REFERENCES public.milestone_definitions (company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.style_milestone_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  style_order_id uuid NOT NULL,
  milestone_definition_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked')),
  completed_on date,
  assignee_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  comment text NOT NULL DEFAULT '' CHECK (length(comment) <= 2000),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, style_order_id, milestone_definition_id)
    REFERENCES public.style_milestone_states (company_id, style_order_id, milestone_definition_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS style_milestone_states_company_unit_idx
  ON public.style_milestone_states (company_id, unit_id);
CREATE INDEX IF NOT EXISTS style_milestone_states_company_style_idx
  ON public.style_milestone_states (company_id, style_order_id);
CREATE INDEX IF NOT EXISTS style_milestone_events_company_unit_idx
  ON public.style_milestone_events (company_id, unit_id);
CREATE INDEX IF NOT EXISTS style_milestone_events_company_style_history_idx
  ON public.style_milestone_events (company_id, style_order_id, milestone_definition_id, created_at DESC);

ALTER TABLE public.style_milestone_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.style_milestone_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS style_milestone_states_company_isolation
  ON public.style_milestone_states;
CREATE POLICY style_milestone_states_company_isolation
  ON public.style_milestone_states
  FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS style_milestone_events_company_isolation
  ON public.style_milestone_events;
CREATE POLICY style_milestone_events_company_isolation
  ON public.style_milestone_events
  FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT SELECT ON public.style_milestone_states, public.style_milestone_events TO authenticated;

CREATE OR REPLACE FUNCTION public.save_style_milestone_update(
  p_company_id uuid,
  p_unit_id uuid,
  p_style_order_id uuid,
  p_milestone_definition_id uuid,
  p_status text,
  p_completed_on date,
  p_assignee_user_id uuid,
  p_comment text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  current_company uuid;
  event_id uuid;
  comment_text text := btrim(coalesce(p_comment, ''));
BEGIN
  current_company := public.current_company_id();
  IF auth.uid() IS NULL OR current_company IS NULL OR p_company_id IS DISTINCT FROM current_company THEN
    RAISE EXCEPTION 'Your company session is unavailable. Sign in again.';
  END IF;
  IF p_status NOT IN ('pending', 'in_progress', 'completed', 'blocked') THEN
    RAISE EXCEPTION 'Choose a valid milestone status.';
  END IF;
  IF p_status = 'completed' AND p_completed_on IS NULL THEN
    RAISE EXCEPTION 'Enter the completion date before marking this milestone completed.';
  END IF;
  IF length(comment_text) > 2000 THEN
    RAISE EXCEPTION 'Comments must be 2,000 characters or fewer.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.style_orders AS style
    WHERE style.id = p_style_order_id AND style.company_id = current_company
  ) THEN
    RAISE EXCEPTION 'The selected style order does not belong to your company.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.milestone_definitions AS milestone
    WHERE milestone.id = p_milestone_definition_id
      AND milestone.company_id = current_company
      AND milestone.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'The selected milestone is not active for your company.';
  END IF;
  IF p_assignee_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles AS profile
    WHERE profile.id = p_assignee_user_id AND profile.company_id = current_company
  ) THEN
    RAISE EXCEPTION 'Choose an assignee from your company.';
  END IF;

  INSERT INTO public.style_milestone_states (
    company_id, unit_id, style_order_id, milestone_definition_id,
    status, completed_on, assignee_user_id, updated_by, updated_at
  )
  VALUES (
    current_company, p_unit_id, p_style_order_id, p_milestone_definition_id,
    p_status, p_completed_on, p_assignee_user_id, auth.uid(), now()
  )
  ON CONFLICT (company_id, style_order_id, milestone_definition_id)
  DO UPDATE SET
    unit_id = EXCLUDED.unit_id,
    status = EXCLUDED.status,
    completed_on = EXCLUDED.completed_on,
    assignee_user_id = EXCLUDED.assignee_user_id,
    updated_by = EXCLUDED.updated_by,
    updated_at = now();

  INSERT INTO public.style_milestone_events (
    company_id, unit_id, style_order_id, milestone_definition_id,
    status, completed_on, assignee_user_id, comment, created_by
  )
  VALUES (
    current_company, p_unit_id, p_style_order_id, p_milestone_definition_id,
    p_status, p_completed_on, p_assignee_user_id, comment_text, auth.uid()
  )
  RETURNING id INTO event_id;

  RETURN event_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_style_milestone_update(uuid, uuid, uuid, uuid, text, date, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_style_milestone_update(uuid, uuid, uuid, uuid, text, date, uuid, text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
