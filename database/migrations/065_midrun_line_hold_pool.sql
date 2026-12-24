DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 001, 013, 014, 061, 062, 063, and 064 before migration 065.';
  END IF;
END
$migration$;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS completion_date date;

CREATE TABLE IF NOT EXISTS public.factory_allocation_midrun_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  factory_allocation_id uuid NOT NULL,
  held_allocation_id uuid NOT NULL,
  style_number text NOT NULL,
  allocation_color text,
  buyer_name text,
  source_line_label text NOT NULL,
  order_quantity integer NOT NULL CHECK (order_quantity > 0),
  produced_quantity integer NOT NULL CHECK (produced_quantity >= 0),
  held_quantity integer NOT NULL CHECK (held_quantity > 0),
  hold_effective_date date NOT NULL,
  locked_through_date date NOT NULL,
  status text NOT NULL DEFAULT 'on_hold'
    CHECK (status IN ('on_hold', 'fabric_ready', 'resumed', 'swapped')),
  decided_by uuid,
  decided_at timestamptz NOT NULL DEFAULT now(),
  fabric_arrived_at timestamptz,
  UNIQUE (company_id, factory_allocation_id),
  UNIQUE (company_id, held_allocation_id),
  FOREIGN KEY (company_id, factory_allocation_id)
    REFERENCES public.factory_allocations(company_id, id),
  FOREIGN KEY (company_id, held_allocation_id)
    REFERENCES public.factory_allocations(company_id, id)
);

ALTER TABLE public.factory_allocation_midrun_holds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS factory_allocation_midrun_holds_company_select
  ON public.factory_allocation_midrun_holds;
CREATE POLICY factory_allocation_midrun_holds_company_select
  ON public.factory_allocation_midrun_holds FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS factory_allocation_midrun_holds_company_insert
  ON public.factory_allocation_midrun_holds;
CREATE POLICY factory_allocation_midrun_holds_company_insert
  ON public.factory_allocation_midrun_holds FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS factory_allocation_midrun_holds_company_update
  ON public.factory_allocation_midrun_holds;
CREATE POLICY factory_allocation_midrun_holds_company_update
  ON public.factory_allocation_midrun_holds FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE ON public.factory_allocation_midrun_holds TO authenticated;

CREATE INDEX IF NOT EXISTS factory_allocation_midrun_holds_company_unit_idx
  ON public.factory_allocation_midrun_holds (company_id, unit_id);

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
     OR v_allocation.ppc_notification_type <> 'partial'
     OR v_allocation.ppc_notification_status NOT IN ('pending', 'acknowledged') THEN
    RAISE EXCEPTION 'Only an active YELLOW · Partial Material allocation can be moved to the hold pool.';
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
  IF EXISTS (
    SELECT 1
    FROM public.production_plans AS plan
    WHERE plan.company_id = v_company_id
      AND plan.factory_allocation_id = v_allocation.id
      AND plan.approval_status = 'approved'
      AND plan.start_date IS NOT NULL
  ) AND p_hold_effective_date <= (
    SELECT MIN(plan.start_date)
    FROM public.production_plans AS plan
    WHERE plan.company_id = v_company_id
      AND plan.factory_allocation_id = v_allocation.id
      AND plan.approval_status = 'approved'
      AND plan.start_date IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Hold effective date must be after the approved production start date.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.production_plans AS plan
    WHERE plan.company_id = v_company_id
      AND plan.factory_allocation_id = v_allocation.id
      AND plan.approval_status = 'approved'
      AND plan.start_date IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'An approved production plan with a start date is required before holding a running line.';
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

CREATE OR REPLACE FUNCTION public.mark_factory_allocation_midrun_fabric_arrived(
  p_hold_id uuid,
  p_unit_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_company_id uuid := public.current_company_id();
  v_hold public.factory_allocation_midrun_holds%ROWTYPE;
BEGIN
  IF v_company_id IS NULL OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Company or reviewer information is unavailable. Sign in again.';
  END IF;
  IF p_unit_id IS NULL THEN
    RAISE EXCEPTION 'Select a manufacturing unit before recording fabric arrival.';
  END IF;

  UPDATE public.factory_allocation_midrun_holds
  SET status = 'fabric_ready',
      fabric_arrived_at = now()
  WHERE id = p_hold_id
    AND company_id = v_company_id
    AND unit_id = p_unit_id
    AND status = 'on_hold'
  RETURNING * INTO v_hold;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This hold is unavailable, belongs to another unit, or is no longer waiting for fabric.';
  END IF;
  RETURN to_jsonb(v_hold);
END
$function$;

REVOKE ALL ON FUNCTION public.hold_factory_allocation_midrun_balance(uuid, integer, date, uuid, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hold_factory_allocation_midrun_balance(uuid, integer, date, uuid, text, text, text, text)
  TO authenticated;
REVOKE ALL ON FUNCTION public.mark_factory_allocation_midrun_fabric_arrived(uuid, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_factory_allocation_midrun_fabric_arrived(uuid, uuid)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
