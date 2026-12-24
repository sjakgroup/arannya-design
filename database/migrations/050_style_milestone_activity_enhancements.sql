DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.style_milestone_states') IS NULL
     OR to_regclass('public.style_milestone_events') IS NULL
     OR to_regclass('public.units') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant and manufacturing-unit migrations, then database/migrations/049_style_milestone_tracking.sql before migration 050.';
  END IF;
END
$migration$;

ALTER TABLE public.style_milestone_states
  ADD COLUMN IF NOT EXISTS target_date_override date;
ALTER TABLE public.style_milestone_events
  ADD COLUMN IF NOT EXISTS target_date date;

ALTER TABLE public.style_milestone_states
  DROP CONSTRAINT IF EXISTS style_milestone_states_status_check;
ALTER TABLE public.style_milestone_states
  ADD CONSTRAINT style_milestone_states_status_check
  CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked', 'not_applicable'));

ALTER TABLE public.style_milestone_events
  DROP CONSTRAINT IF EXISTS style_milestone_events_status_check;
ALTER TABLE public.style_milestone_events
  ADD CONSTRAINT style_milestone_events_status_check
  CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked', 'not_applicable'));

CREATE OR REPLACE FUNCTION public.save_style_milestone_activity(
  p_company_id uuid,
  p_unit_id uuid,
  p_style_order_id uuid,
  p_milestone_definition_id uuid,
  p_status text,
  p_target_date date,
  p_target_date_override date,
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
  IF p_unit_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.units AS unit
    WHERE unit.id = p_unit_id AND unit.company_id = current_company
  ) THEN
    RAISE EXCEPTION 'Select a valid manufacturing unit for your company.';
  END IF;
  IF p_status IS NULL
     OR p_status NOT IN ('pending', 'in_progress', 'completed', 'blocked', 'not_applicable') THEN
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
    status, target_date_override, completed_on, assignee_user_id, updated_by, updated_at
  )
  VALUES (
    current_company, p_unit_id, p_style_order_id, p_milestone_definition_id,
    p_status, p_target_date_override, p_completed_on, p_assignee_user_id, auth.uid(), now()
  )
  ON CONFLICT (company_id, style_order_id, milestone_definition_id)
  DO UPDATE SET
    unit_id = EXCLUDED.unit_id,
    status = EXCLUDED.status,
    target_date_override = EXCLUDED.target_date_override,
    completed_on = EXCLUDED.completed_on,
    assignee_user_id = EXCLUDED.assignee_user_id,
    updated_by = EXCLUDED.updated_by,
    updated_at = now();

  INSERT INTO public.style_milestone_events (
    company_id, unit_id, style_order_id, milestone_definition_id,
    status, target_date, completed_on, assignee_user_id, comment, created_by
  )
  VALUES (
    current_company, p_unit_id, p_style_order_id, p_milestone_definition_id,
    p_status, p_target_date, p_completed_on, p_assignee_user_id, comment_text, auth.uid()
  )
  RETURNING id INTO event_id;

  RETURN event_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_style_milestone_activity(uuid, uuid, uuid, uuid, text, date, date, date, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_style_milestone_activity(uuid, uuid, uuid, uuid, text, date, date, date, uuid, text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
