DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.profiles') IS NULL
     OR to_regclass('public.system_roles') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.factory_allocation_events') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant, role, production-planning, and allocation-event migrations before migration 080.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocation_events
  DROP CONSTRAINT IF EXISTS factory_allocation_events_event_type_check;

ALTER TABLE public.factory_allocation_events
  ADD CONSTRAINT factory_allocation_events_event_type_check
  CHECK (event_type IN (
    'allocated', 'moved', 'split', 'merged', 'quantity_changed',
    'held', 'resumed', 'unallocated', 'shifted',
    'unit_closure', 'line_closure', 'undo', 'reset'
  ));

DO $migration$
BEGIN
  IF to_regclass('public.factory_allocation_midrun_holds') IS NOT NULL THEN
    ALTER TABLE public.factory_allocation_midrun_holds
      DROP CONSTRAINT IF EXISTS factory_allocation_midrun_holds_status_check;
    ALTER TABLE public.factory_allocation_midrun_holds
      ADD CONSTRAINT factory_allocation_midrun_holds_status_check
      CHECK (status IN ('on_hold', 'fabric_ready', 'resumed', 'swapped', 'returned_to_unallocated', 'reset'));
  END IF;
END
$migration$;

CREATE OR REPLACE FUNCTION public.reset_current_company_production_planning()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  active_company_id uuid;
  assigned_role text;
  assigned_role_name text;
  assigned_permissions jsonb;
  plans_deleted bigint := 0;
  allocations_reset bigint := 0;
  manpower_plans_deleted bigint := 0;
  assignments_released bigint := 0;
  holds_reset bigint := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to reset production planning.';
  END IF;

  active_company_id := public.current_company_id();
  IF active_company_id IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Please sign in again.';
  END IF;

  SELECT profile.role::text
  INTO assigned_role
  FROM public.profiles AS profile
  WHERE profile.id = auth.uid()
    AND profile.company_id::text = active_company_id::text;

  IF assigned_role IS NULL THEN
    RAISE EXCEPTION 'Your profile does not have a role in the active company.';
  END IF;

  SELECT system_role.name, system_role.permissions
  INTO assigned_role_name, assigned_permissions
  FROM public.system_roles AS system_role
  WHERE system_role.company_id = active_company_id
    AND (
      system_role.id::text = assigned_role
      OR lower(system_role.name) = lower(assigned_role)
      OR lower(coalesce(system_role.key, '')) = lower(assigned_role)
    )
  ORDER BY CASE WHEN system_role.id::text = assigned_role THEN 0 ELSE 1 END
  LIMIT 1;

  IF lower(regexp_replace(coalesce(assigned_role_name, ''), '[^a-z0-9]', '', 'g'))
       NOT IN ('admin', 'administrator', 'superadmin', 'superadministrator', 'companyadmin')
     AND NOT (
       coalesce(assigned_permissions, '{}'::jsonb) @> '{"all": true}'::jsonb
       OR coalesce(assigned_permissions, '{}'::jsonb) @> '{"production_planning_edit": true}'::jsonb
       OR coalesce(assigned_permissions, '{}'::jsonb) @> '["all"]'::jsonb
       OR coalesce(assigned_permissions, '{}'::jsonb) @> '["production_planning_edit"]'::jsonb
     ) THEN
    RAISE EXCEPTION 'You do not have permission to reset production planning.';
  END IF;

  PERFORM 1
  FROM public.factory_allocations AS allocation
  WHERE allocation.company_id = active_company_id
  FOR UPDATE;

  INSERT INTO public.factory_allocation_events (
    company_id,
    unit_id,
    factory_allocation_id,
    parent_allocation_id,
    style_order_id,
    event_type,
    previous_unit_id,
    previous_factory_name,
    previous_floor_name,
    previous_start_date,
    previous_end_date,
    previous_quantity,
    new_unit_id,
    new_quantity,
    reason,
    actor_id,
    meta
  )
  SELECT active_company_id,
         allocation.unit_id,
         allocation.id,
         allocation.parent_allocation_id,
         allocation.style_order_id,
         'reset',
         allocation.unit_id,
         allocation.factory_name,
         allocation.floor_name,
         allocation.start_date,
         allocation.end_date,
         coalesce(allocation.allocation_quantity, allocation.order_quantity, 0),
         allocation.unit_id,
         0,
         'Company-wide production planning reset',
         auth.uid(),
         jsonb_build_object('scope', 'all_company_units')
  FROM public.factory_allocations AS allocation
  WHERE allocation.company_id = active_company_id
    AND allocation.parent_allocation_id IS NULL;

  DELETE FROM public.production_plans AS plan
  WHERE plan.company_id = active_company_id;
  GET DIAGNOSTICS plans_deleted = ROW_COUNT;

  IF to_regclass('public.factory_manpower_plans') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.factory_manpower_plans WHERE company_id = $1'
      USING active_company_id;
    GET DIAGNOSTICS manpower_plans_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.line_manpower_assignments') IS NOT NULL THEN
    EXECUTE '
      UPDATE public.line_manpower_assignments
      SET status = ''released'',
          released_on = coalesce(released_on, current_date),
          factory_allocation_id = NULL,
          updated_at = now()
      WHERE company_id = $1
        AND status <> ''released''
    ' USING active_company_id;
    GET DIAGNOSTICS assignments_released = ROW_COUNT;
  END IF;

  IF to_regclass('public.factory_allocation_midrun_holds') IS NOT NULL THEN
    EXECUTE '
      UPDATE public.factory_allocation_midrun_holds
      SET status = ''reset''
      WHERE company_id = $1
        AND status <> ''reset''
    ' USING active_company_id;
    GET DIAGNOSTICS holds_reset = ROW_COUNT;
  END IF;

  UPDATE public.factory_allocations AS allocation
  SET status = CASE
        WHEN allocation.parent_allocation_id IS NULL THEN 'pending'
        ELSE 'cancelled'
      END,
      order_quantity = CASE
        WHEN allocation.parent_allocation_id IS NULL
          THEN coalesce(nullif(allocation.original_order_quantity, 0), allocation.order_quantity, 0)
        ELSE 0
      END,
      allocation_quantity = 0,
      factory_name = '',
      floor_name = '',
      lines_required = 0,
      daily_output = 0,
      start_date = NULL,
      end_date = NULL,
      planned_pcd = NULL,
      variance = 0,
      fabric_cutting_status = NULL,
      trims_status = NULL,
      packing_status = NULL,
      ppc_notification_type = 'none',
      ppc_notification_status = 'none',
      ppc_decision_reason = NULL,
      ppc_decided_by = NULL,
      ppc_decided_at = NULL,
      notes = nullif(btrim(regexp_replace(coalesce(allocation.notes, ''), '\[\[LP_REPLAN_QUEUE:[^]]+\]\]', '', 'g')), '')
  WHERE allocation.company_id = active_company_id;
  GET DIAGNOSTICS allocations_reset = ROW_COUNT;

  RETURN jsonb_build_object(
    'production_plans_deleted', plans_deleted,
    'allocations_reset', allocations_reset,
    'manpower_plans_deleted', manpower_plans_deleted,
    'assignments_released', assignments_released,
    'midrun_holds_reset', holds_reset
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.reset_current_company_production_planning() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_current_company_production_planning() TO authenticated;

NOTIFY pgrst, 'reload schema';
