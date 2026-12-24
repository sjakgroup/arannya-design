DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regprocedure('public.hold_factory_allocation_midrun_balance(uuid, integer, date, uuid, text, text, text, text)') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 001, 013, 014, 061, 062, 063, 064, 065, 066, and 067 before migration 068.';
  END IF;
END
$migration$;

-- Relax the mid-run hold rule: an approved production plan with a start date is no
-- longer mandatory. When no approved plan exists, the allocation start date is used
-- as the fallback reference for validating the hold effective date.
CREATE OR REPLACE FUNCTION public.hold_factory_allocation_midrun_balance(
  p_allocation_id uuid,
  p_produced_quantity integer,
  p_hold_effective_date date,
  p_unit_id uuid,
  p_style_number text,
  p_color text,
  p_buyer_name text,
  p_line_label text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_company_id uuid := public.current_company_id();
  v_user_id uuid := auth.uid();
  v_allocation public.factory_allocations%ROWTYPE;
  v_held_allocation public.factory_allocations%ROWTYPE;
  v_hold public.factory_allocation_midrun_holds%ROWTYPE;
  v_order_quantity integer;
  v_held_quantity integer;
  v_lock_date date;
  v_unit_name text;
  v_allocation_factory_name text;
  v_reference_start date;
BEGIN
  IF v_company_id IS NULL OR v_user_id IS NULL THEN
    RAISE EXCEPTION 'Company or PPC reviewer information is unavailable. Sign in again.';
  END IF;
  IF p_unit_id IS NULL THEN
    RAISE EXCEPTION 'Select a manufacturing unit before holding the line balance.';
  END IF;
  IF p_produced_quantity IS NULL OR p_produced_quantity < 0 THEN
    RAISE EXCEPTION 'Produced quantity must be a whole number greater than or equal to zero.';
  END IF;
  IF p_hold_effective_date IS NULL THEN
    RAISE EXCEPTION 'Choose a hold effective date.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.factory_capacity_master
    WHERE id = p_unit_id AND company_id = v_company_id
  ) THEN
    RAISE EXCEPTION 'The selected manufacturing unit is unavailable in this company.';
  END IF;

  SELECT *
  INTO v_allocation
  FROM public.factory_allocations
  WHERE id = p_allocation_id
    AND company_id = v_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected allocation is unavailable in this company.';
  END IF;
  IF v_allocation.unit_id IS NOT NULL AND v_allocation.unit_id <> p_unit_id THEN
    RAISE EXCEPTION 'The selected allocation belongs to a different manufacturing unit.';
  END IF;
  IF v_allocation.unit_id IS NULL THEN
    SELECT unit_name INTO v_unit_name
    FROM public.factory_capacity_master
    WHERE id = p_unit_id AND company_id = v_company_id;
    v_allocation_factory_name := BTRIM(REGEXP_REPLACE(
      COALESCE(v_allocation.factory_name, ''), '\s+\(.*$', ''
    ));
    IF LOWER(v_allocation_factory_name) <> LOWER(BTRIM(v_unit_name)) THEN
      RAISE EXCEPTION 'The selected allocation is not assigned to the active manufacturing unit.';
    END IF;
  END IF;
  IF LOWER(COALESCE(v_allocation.status, 'allocated')) <> 'allocated'
     OR v_allocation.ppc_notification_type NOT IN ('partial', 'shortage')
     OR v_allocation.ppc_notification_status NOT IN ('pending', 'acknowledged') THEN
    RAISE EXCEPTION 'Only an active YELLOW · Partial or RED · Shortage allocation can be moved to the hold pool.';
  END IF;

  v_order_quantity := COALESCE(
    v_allocation.allocation_quantity,
    v_allocation.order_quantity,
    v_allocation.original_order_quantity,
    0
  );
  v_held_quantity := v_order_quantity - p_produced_quantity;
  IF v_order_quantity <= 0 OR p_produced_quantity >= v_order_quantity THEN
    RAISE EXCEPTION 'Produced quantity must be less than the active order quantity (% pcs).', v_order_quantity;
  END IF;

  -- Reference start date: earliest approved plan start date, falling back to the
  -- allocation start date when no approved plan exists.
  SELECT MIN(plan.start_date)
  INTO v_reference_start
  FROM public.production_plans AS plan
  WHERE plan.company_id = v_company_id
    AND plan.factory_allocation_id = v_allocation.id
    AND plan.approval_status = 'approved'
    AND plan.start_date IS NOT NULL;

  IF v_reference_start IS NULL THEN
    v_reference_start := v_allocation.start_date;
  END IF;

  IF v_reference_start IS NOT NULL AND p_hold_effective_date <= v_reference_start THEN
    RAISE EXCEPTION 'Hold effective date must be after the production start date (%).', v_reference_start;
  END IF;

  v_lock_date := p_hold_effective_date - 1;
  UPDATE public.factory_allocations
  SET order_quantity = p_produced_quantity,
      allocation_quantity = p_produced_quantity,
      end_date = v_lock_date,
      ppc_notification_status = 'midrun_hold',
      ppc_decision_reason = 'Mid-run balance moved to the hold pool.',
      ppc_decided_by = v_user_id,
      ppc_decided_at = now(),
      unit_id = COALESCE(unit_id, p_unit_id)
  WHERE id = v_allocation.id
    AND company_id = v_company_id
  RETURNING * INTO v_allocation;

  UPDATE public.production_plans
  SET order_quantity = p_produced_quantity,
      completion_date = v_lock_date
  WHERE company_id = v_company_id
    AND factory_allocation_id = v_allocation.id
    AND approval_status = 'approved';

  INSERT INTO public.factory_allocations (
    company_id, unit_id, style_order_id, parent_allocation_id,
    original_order_quantity, purchase_order_id, buyer_name, style_number,
    product_category, color, order_quantity, booking_sam, fob_date,
    est_pcd_date, factory_name, floor_name, lines_required,
    allocation_quantity, daily_output, start_date, end_date, planned_pcd,
    variance, notes, status, ppc_notification_type, ppc_notification_status
  )
  VALUES (
    v_company_id, p_unit_id, v_allocation.style_order_id, v_allocation.id,
    COALESCE(v_allocation.original_order_quantity, v_order_quantity),
    v_allocation.purchase_order_id, v_allocation.buyer_name,
    v_allocation.style_number, v_allocation.product_category, v_allocation.color,
    v_held_quantity, v_allocation.booking_sam, v_allocation.fob_date,
    v_allocation.est_pcd_date, '', '', 0, 0,
    COALESCE(v_allocation.daily_output, 0), NULL, NULL, NULL,
    0, 'Mid-run balance held pending material readiness.', 'on_hold',
    'none', 'on_hold'
  )
  RETURNING * INTO v_held_allocation;

  INSERT INTO public.factory_allocation_midrun_holds (
    company_id, unit_id, factory_allocation_id, held_allocation_id,
    style_number, allocation_color, buyer_name, source_line_label,
    order_quantity, produced_quantity, held_quantity, hold_effective_date,
    locked_through_date, decided_by
  )
  VALUES (
    v_company_id, p_unit_id, v_allocation.id, v_held_allocation.id,
    COALESCE(NULLIF(BTRIM(p_style_number), ''), v_allocation.style_number, 'Style not specified'),
    NULLIF(BTRIM(p_color), ''), NULLIF(BTRIM(p_buyer_name), ''),
    COALESCE(NULLIF(BTRIM(p_line_label), ''), 'Line not assigned'),
    v_order_quantity, p_produced_quantity, v_held_quantity,
    p_hold_effective_date, v_lock_date, v_user_id
  )
  RETURNING * INTO v_hold;

  RETURN jsonb_build_object(
    'hold', to_jsonb(v_hold),
    'parent_allocation', to_jsonb(v_allocation),
    'held_allocation', to_jsonb(v_held_allocation)
  );
END
$function$;

REVOKE ALL ON FUNCTION public.hold_factory_allocation_midrun_balance(uuid, integer, date, uuid, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hold_factory_allocation_midrun_balance(uuid, integer, date, uuid, text, text, text, text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
