DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL
     OR to_regclass('public.factory_allocation_midrun_holds') IS NULL
     OR to_regclass('public.factory_allocation_events') IS NULL
     OR to_regclass('public.line_manpower_assignments') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 001, 013, 061, 064, 065, 067, 071, and 072 before migration 073.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocation_midrun_holds
  DROP CONSTRAINT IF EXISTS factory_allocation_midrun_holds_company_id_factory_allocation_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS factory_allocation_midrun_holds_active_source_idx
  ON public.factory_allocation_midrun_holds (company_id, factory_allocation_id)
  WHERE status IN ('on_hold', 'fabric_ready');

CREATE OR REPLACE FUNCTION public.reset_factory_allocation_group_fresh(
  p_parent_allocation_id uuid,
  p_order_quantity integer,
  p_unit_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_company_id uuid := public.current_company_id();
  v_parent public.factory_allocations%ROWTYPE;
  v_child_ids uuid[];
  v_group_ids uuid[];
  v_cancelled_count integer;
  v_style_order_quantity integer;
  v_unit_name text;
BEGIN
  IF v_company_id IS NULL OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Company or reviewer information is unavailable. Sign in again.';
  END IF;
  IF p_unit_id IS NULL THEN
    RAISE EXCEPTION 'Select a manufacturing unit before resetting this allocation.';
  END IF;
  IF p_order_quantity IS NULL OR p_order_quantity <= 0 THEN
    RAISE EXCEPTION 'The current Style Order quantity must be greater than zero.';
  END IF;
  SELECT unit_name
  INTO v_unit_name
  FROM public.factory_capacity_master
  WHERE id = p_unit_id
    AND company_id = v_company_id
    AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected manufacturing unit is unavailable in this company.';
  END IF;

  SELECT *
  INTO v_parent
  FROM public.factory_allocations
  WHERE id = p_parent_allocation_id
    AND company_id = v_company_id
  FOR UPDATE;
  IF NOT FOUND OR v_parent.parent_allocation_id IS NOT NULL THEN
    RAISE EXCEPTION 'Select a valid parent allocation from this company.';
  END IF;
  IF v_parent.unit_id IS NOT NULL AND v_parent.unit_id <> p_unit_id THEN
    RAISE EXCEPTION 'This allocation belongs to a different manufacturing unit. Select its unit before resetting it.';
  END IF;
  IF v_parent.unit_id IS NULL
     AND BTRIM(COALESCE(v_parent.factory_name, '')) <> ''
     AND LOWER(BTRIM(REGEXP_REPLACE(v_parent.factory_name, '\s+\(.*$', ''))) <> LOWER(BTRIM(v_unit_name)) THEN
    RAISE EXCEPTION 'This allocation belongs to a different manufacturing unit. Select its unit before resetting it.';
  END IF;
  IF v_parent.style_order_id IS NULL THEN
    RAISE EXCEPTION 'This allocation is not linked to a Style Order and cannot be reset to its current quantity.';
  END IF;
  SELECT order_quantity
  INTO v_style_order_quantity
  FROM public.style_orders
  WHERE id = v_parent.style_order_id
    AND company_id = v_company_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The linked Style Order is unavailable in this company.';
  END IF;
  IF v_style_order_quantity IS NOT NULL AND p_order_quantity > v_style_order_quantity THEN
    RAISE EXCEPTION 'Reset quantity (%) cannot exceed the current Style Order quantity (%).',
      p_order_quantity, v_style_order_quantity;
  END IF;

  PERFORM 1
  FROM public.factory_allocations
  WHERE parent_allocation_id = v_parent.id
    AND company_id = v_company_id
  FOR UPDATE;

  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
  INTO v_child_ids
  FROM public.factory_allocations
  WHERE parent_allocation_id = v_parent.id
    AND company_id = v_company_id;
  v_group_ids := array_prepend(v_parent.id, v_child_ids);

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
  SELECT v_company_id,
         COALESCE(allocation.unit_id, p_unit_id),
         allocation.id,
         allocation.parent_allocation_id,
         allocation.style_order_id,
         'unallocated',
         allocation.unit_id,
         allocation.factory_name,
         allocation.floor_name,
         allocation.start_date,
         allocation.end_date,
         allocation.allocation_quantity,
         p_unit_id,
         0,
         'Reset allocation group to current Style Order quantity',
         auth.uid(),
         jsonb_build_object('reset_to_fresh', true, 'current_order_quantity', p_order_quantity)
  FROM public.factory_allocations AS allocation
  WHERE allocation.company_id = v_company_id
    AND allocation.id = ANY(v_group_ids);

  UPDATE public.production_plans
  SET factory_allocation_id = NULL,
      ppc_deallocated_at = now()
  WHERE company_id = v_company_id
    AND factory_allocation_id = ANY(v_group_ids);

  UPDATE public.factory_allocation_midrun_holds
  SET status = 'returned_to_unallocated'
  WHERE company_id = v_company_id
    AND status IN ('on_hold', 'fabric_ready')
    AND (
      factory_allocation_id = ANY(v_group_ids)
      OR held_allocation_id = ANY(v_group_ids)
    );

  IF to_regclass('public.factory_manpower_plans') IS NOT NULL THEN
    EXECUTE '
      DELETE FROM public.factory_manpower_plans
      WHERE company_id = $1
        AND factory_allocation_id = ANY($2)
    ' USING v_company_id, v_group_ids;
  END IF;

  UPDATE public.line_manpower_assignments
  SET status = 'released',
      released_on = COALESCE(released_on, current_date),
      factory_allocation_id = NULL,
      updated_at = now()
  WHERE company_id = v_company_id
    AND factory_allocation_id = ANY(v_group_ids);

  UPDATE public.factory_allocations
  SET status = 'cancelled',
      order_quantity = 0,
      allocation_quantity = 0,
      factory_name = '',
      floor_name = '',
      lines_required = 0,
      start_date = NULL,
      end_date = NULL,
      planned_pcd = NULL,
      daily_output = 0,
      fabric_cutting_status = NULL,
      trims_status = NULL,
      packing_status = NULL,
      ppc_notification_type = 'none',
      ppc_notification_status = 'none'
  WHERE company_id = v_company_id
    AND parent_allocation_id = v_parent.id;
  GET DIAGNOSTICS v_cancelled_count = ROW_COUNT;

  UPDATE public.factory_allocations
  SET unit_id = p_unit_id,
      original_order_quantity = p_order_quantity,
      order_quantity = p_order_quantity,
      allocation_quantity = 0,
      factory_name = '',
      floor_name = '',
      lines_required = 0,
      start_date = NULL,
      end_date = NULL,
      planned_pcd = NULL,
      daily_output = 0,
      variance = 0,
      status = 'pending',
      fabric_cutting_status = NULL,
      trims_status = NULL,
      packing_status = NULL,
      ppc_notification_type = 'none',
      ppc_notification_status = 'none',
      ppc_decision_reason = NULL,
      ppc_decided_by = NULL,
      ppc_decided_at = NULL,
      notes = CONCAT_WS(E'\n', NULLIF(BTRIM(notes), ''),
        'Reset to fresh allocation quantity by PPC on ' || now()::text)
  WHERE id = v_parent.id
    AND company_id = v_company_id
  RETURNING * INTO v_parent;

  RETURN jsonb_build_object(
    'allocation', to_jsonb(v_parent),
    'cancelled_splits', v_cancelled_count
  );
END
$function$;

REVOKE ALL ON FUNCTION public.reset_factory_allocation_group_fresh(uuid, integer, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_factory_allocation_group_fresh(uuid, integer, uuid)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
