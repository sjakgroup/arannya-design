DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.factory_allocation_midrun_holds') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL
     OR to_regclass('public.units') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 001, 061, 062, and 065 before migration 066.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocation_midrun_holds
  ADD COLUMN IF NOT EXISTS resumed_factory_id uuid,
  ADD COLUMN IF NOT EXISTS resumed_floor_id uuid,
  ADD COLUMN IF NOT EXISTS resumed_line_number integer,
  ADD COLUMN IF NOT EXISTS resumed_line_label text,
  ADD COLUMN IF NOT EXISTS resumed_start_date date,
  ADD COLUMN IF NOT EXISTS resumed_end_date date,
  ADD COLUMN IF NOT EXISTS resumed_by uuid,
  ADD COLUMN IF NOT EXISTS resumed_at timestamptz;

CREATE OR REPLACE FUNCTION public.resume_factory_allocation_midrun_hold(
  p_hold_id uuid,
  p_target_factory_id uuid,
  p_target_floor_id uuid,
  p_line_number integer,
  p_start_date date,
  p_end_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_company_id uuid := public.current_company_id();
  v_user_id uuid := auth.uid();
  v_hold public.factory_allocation_midrun_holds%ROWTYPE;
  v_held_allocation public.factory_allocations%ROWTYPE;
  v_factory public.factory_capacity_master%ROWTYPE;
  v_floor public.units%ROWTYPE;
  v_line_label text;
  v_prefix text;
BEGIN
  IF v_company_id IS NULL OR v_user_id IS NULL THEN
    RAISE EXCEPTION 'Company or PPC reviewer information is unavailable. Sign in again.';
  END IF;
  IF p_target_factory_id IS NULL OR p_target_floor_id IS NULL OR p_line_number IS NULL THEN
    RAISE EXCEPTION 'Select a target unit, floor, and line.';
  END IF;
  IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
    RAISE EXCEPTION 'Choose a valid stitching start date and an end date on or after it.';
  END IF;

  SELECT *
  INTO v_factory
  FROM public.factory_capacity_master
  WHERE id = p_target_factory_id
    AND company_id = v_company_id
    AND is_active
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The target manufacturing unit is unavailable in this company.';
  END IF;

  SELECT *
  INTO v_floor
  FROM public.units
  WHERE id = p_target_floor_id
    AND company_id = v_company_id
    AND factory_capacity_master_id = p_target_factory_id
    AND is_active
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected floor is unavailable in the target manufacturing unit.';
  END IF;
  IF p_line_number < v_floor.line_start
     OR p_line_number >= v_floor.line_start + v_floor.lines THEN
    RAISE EXCEPTION 'The selected line is not configured on this floor.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(
    v_company_id::text || ':' || p_target_factory_id::text || ':' ||
    p_target_floor_id::text || ':' || p_line_number::text
  ));

  SELECT *
  INTO v_hold
  FROM public.factory_allocation_midrun_holds
  WHERE id = p_hold_id
    AND company_id = v_company_id
  FOR UPDATE;
  IF NOT FOUND OR v_hold.status <> 'fabric_ready' THEN
    RAISE EXCEPTION 'This held style is unavailable or is not ready to resume.';
  END IF;

  SELECT *
  INTO v_held_allocation
  FROM public.factory_allocations
  WHERE id = v_hold.held_allocation_id
    AND company_id = v_company_id
  FOR UPDATE;
  IF NOT FOUND OR LOWER(COALESCE(v_held_allocation.status, '')) <> 'on_hold' THEN
    RAISE EXCEPTION 'The held allocation is unavailable or has already been resumed.';
  END IF;

  v_prefix := v_factory.unit_name || ' (' || v_floor.name || ':';
  IF EXISTS (
    SELECT 1
    FROM public.factory_allocations AS allocation
    WHERE allocation.company_id = v_company_id
      AND allocation.id <> v_held_allocation.id
      AND LOWER(COALESCE(allocation.status, '')) = 'allocated'
      AND LOWER(COALESCE(allocation.ppc_notification_status, '')) <> 'midrun_hold'
      AND LEFT(LOWER(COALESCE(allocation.factory_name, '')), LENGTH(v_prefix)) = LOWER(v_prefix)
      AND allocation.factory_name ~* (
        'Line[[:space:]]+0*' || p_line_number::text || '([^[:digit:]]|$)'
      )
  ) THEN
    RAISE EXCEPTION 'This line is no longer free. Refresh the line list and select another line.';
  END IF;

  v_line_label := v_factory.unit_name || ' · ' || v_floor.name ||
    ' · Line ' || LPAD(p_line_number::text, 2, '0');

  UPDATE public.factory_allocations
  SET unit_id = p_target_factory_id,
      factory_name = v_factory.unit_name || ' (' || v_floor.name ||
        ': Line ' || LPAD(p_line_number::text, 2, '0') || ')',
      floor_name = v_floor.name,
      lines_required = 1,
      allocation_quantity = v_hold.held_quantity,
      order_quantity = v_hold.held_quantity,
      start_date = p_start_date,
      end_date = p_end_date,
      status = 'allocated',
      ppc_notification_type = 'none',
      ppc_notification_status = 'resumed',
      notes = CONCAT_WS(E'\n', NULLIF(BTRIM(notes), ''),
        'Resumed on ' || v_line_label || ' (Shifted from ' || v_hold.source_line_label || ')')
  WHERE id = v_held_allocation.id
    AND company_id = v_company_id
  RETURNING * INTO v_held_allocation;

  UPDATE public.factory_allocation_midrun_holds
  SET status = 'resumed',
      resumed_factory_id = p_target_factory_id,
      resumed_floor_id = p_target_floor_id,
      resumed_line_number = p_line_number,
      resumed_line_label = v_line_label,
      resumed_start_date = p_start_date,
      resumed_end_date = p_end_date,
      resumed_by = v_user_id,
      resumed_at = now()
  WHERE id = v_hold.id
    AND company_id = v_company_id
  RETURNING * INTO v_hold;

  RETURN jsonb_build_object(
    'hold', to_jsonb(v_hold),
    'allocation', to_jsonb(v_held_allocation)
  );
END
$function$;

REVOKE ALL ON FUNCTION public.resume_factory_allocation_midrun_hold(uuid, uuid, uuid, integer, date, date)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resume_factory_allocation_midrun_hold(uuid, uuid, uuid, integer, date, date)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
