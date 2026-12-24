DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration before migration 062.';
  END IF;

  IF to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.purchase_orders') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.po_delivery_schedules') IS NULL
     OR to_regclass('public.po_color_quantities') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 013, 014, 015, 016, and 061 before migration 062.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'factory_allocations'
      AND column_name = 'unit_id'
  ) OR EXISTS (
    SELECT required.column_name
    FROM (VALUES
      ('parent_allocation_id'),
      ('original_order_quantity'),
      ('order_quantity'),
      ('allocation_quantity')
    ) AS required(column_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.columns actual
      WHERE actual.table_schema = 'public'
        AND actual.table_name = 'factory_allocations'
        AND actual.column_name = required.column_name
    )
  ) THEN
    RAISE EXCEPTION 'Run migrations 013, 015, and 061 and ensure split quantity columns exist before migration 062.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_plans'
      AND column_name = 'factory_allocation_id'
  ) THEN
    RAISE EXCEPTION 'Run migration 013 before migration 062.';
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS factory_allocations_company_parent_idx
  ON public.factory_allocations (company_id, parent_allocation_id);

CREATE OR REPLACE FUNCTION public.create_factory_allocation_split(
  p_parent_allocation_id uuid,
  p_split_quantity integer,
  p_purchase_order_id uuid,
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
  v_child public.factory_allocations%ROWTYPE;
  v_available_quantity integer;
  v_po_quantity numeric;
  v_po_reserved_quantity numeric;
BEGIN
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Sign in again.';
  END IF;
  IF p_unit_id IS NULL THEN
    RAISE EXCEPTION 'Select one manufacturing unit before splitting an order.';
  END IF;
  IF p_split_quantity IS NULL OR p_split_quantity <= 0 THEN
    RAISE EXCEPTION 'Split quantity must be a positive whole number.';
  END IF;

  SELECT *
  INTO v_parent
  FROM public.factory_allocations
  WHERE id = p_parent_allocation_id
    AND company_id = v_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The parent allocation is unavailable in this company.';
  END IF;
  IF v_parent.parent_allocation_id IS NOT NULL THEN
    RAISE EXCEPTION 'Only a parent allocation can be split.';
  END IF;
  IF v_parent.unit_id IS NOT NULL AND v_parent.unit_id <> p_unit_id THEN
    RAISE EXCEPTION 'The selected manufacturing unit does not match this allocation.';
  END IF;

  v_available_quantity :=
    COALESCE(v_parent.order_quantity, v_parent.original_order_quantity, 0)
    - COALESCE(v_parent.allocation_quantity, 0);
  IF p_split_quantity > v_available_quantity THEN
    RAISE EXCEPTION 'Split quantity exceeds the remaining unallocated order quantity (% pcs).', v_available_quantity;
  END IF;

  IF p_purchase_order_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.purchase_orders
    WHERE id = p_purchase_order_id
      AND company_id = v_company_id
      AND style_order_id = v_parent.style_order_id
  ) THEN
    RAISE EXCEPTION 'Choose a purchase order linked to this style and company.';
  END IF;

  IF p_purchase_order_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.po_delivery_schedules
      WHERE company_id = v_company_id
        AND purchase_order_id = p_purchase_order_id
    ) AND NOT EXISTS (
      SELECT 1
      FROM public.po_delivery_schedules
      WHERE company_id = v_company_id
        AND purchase_order_id = p_purchase_order_id
        AND LOWER(BTRIM(color)) = LOWER(BTRIM(v_parent.color))
    ) THEN
      RAISE EXCEPTION 'The selected purchase order has no delivery quantity for this color.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.po_delivery_schedules
      WHERE company_id = v_company_id
        AND purchase_order_id = p_purchase_order_id
    ) AND EXISTS (
      SELECT 1
      FROM public.po_color_quantities
      WHERE company_id = v_company_id
        AND po_id = p_purchase_order_id
    ) AND NOT EXISTS (
      SELECT 1
      FROM public.po_color_quantities
      WHERE company_id = v_company_id
        AND po_id = p_purchase_order_id
        AND LOWER(BTRIM(color)) = LOWER(BTRIM(v_parent.color))
    ) THEN
      RAISE EXCEPTION 'The selected purchase order has no quantity for this color.';
    END IF;

    SELECT COALESCE(
      (
        SELECT SUM(schedule.total_quantity)
        FROM public.po_delivery_schedules AS schedule
        WHERE schedule.company_id = v_company_id
          AND schedule.purchase_order_id = p_purchase_order_id
          AND LOWER(BTRIM(schedule.color)) = LOWER(BTRIM(v_parent.color))
      ),
      (
        SELECT SUM(color_quantity.total_quantity)
        FROM public.po_color_quantities AS color_quantity
        WHERE color_quantity.company_id = v_company_id
          AND color_quantity.po_id = p_purchase_order_id
          AND LOWER(BTRIM(color_quantity.color)) = LOWER(BTRIM(v_parent.color))
      ),
      (
        SELECT purchase_order.total_quantity
        FROM public.purchase_orders AS purchase_order
        WHERE purchase_order.id = p_purchase_order_id
          AND purchase_order.company_id = v_company_id
      ),
      0
    )
    INTO v_po_quantity;

    SELECT COALESCE(SUM(
      CASE
        WHEN allocation.parent_allocation_id IS NULL THEN COALESCE(allocation.allocation_quantity, 0)
        ELSE COALESCE(allocation.order_quantity, 0)
      END
    ), 0)
    INTO v_po_reserved_quantity
    FROM public.factory_allocations AS allocation
    WHERE allocation.company_id = v_company_id
      AND allocation.purchase_order_id = p_purchase_order_id
      AND LOWER(BTRIM(allocation.color)) = LOWER(BTRIM(v_parent.color))
      AND COALESCE(allocation.parent_allocation_id, allocation.id) <> v_parent.id;

    IF p_split_quantity > GREATEST(0, v_po_quantity - v_po_reserved_quantity) THEN
      RAISE EXCEPTION 'The selected purchase order has only % pcs available for this color.',
        GREATEST(0, v_po_quantity - v_po_reserved_quantity);
    END IF;
  END IF;

  UPDATE public.factory_allocations
  SET order_quantity = COALESCE(order_quantity, original_order_quantity, 0) - p_split_quantity,
      unit_id = COALESCE(unit_id, p_unit_id)
  WHERE id = v_parent.id
    AND company_id = v_company_id;

  INSERT INTO public.factory_allocations (
    company_id,
    unit_id,
    style_order_id,
    parent_allocation_id,
    original_order_quantity,
    purchase_order_id,
    buyer_name,
    style_number,
    product_category,
    color,
    order_quantity,
    booking_sam,
    fob_date,
    est_pcd_date,
    factory_name,
    floor_name,
    lines_required,
    allocation_quantity,
    daily_output,
    start_date,
    end_date,
    planned_pcd,
    variance,
    notes,
    status
  )
  VALUES (
    v_company_id,
    p_unit_id,
    v_parent.style_order_id,
    v_parent.id,
    COALESCE(v_parent.original_order_quantity, v_parent.order_quantity),
    p_purchase_order_id,
    v_parent.buyer_name,
    v_parent.style_number,
    v_parent.product_category,
    v_parent.color,
    p_split_quantity,
    v_parent.booking_sam,
    v_parent.fob_date,
    v_parent.est_pcd_date,
    '',
    '',
    0,
    0,
    COALESCE(v_parent.daily_output, 0),
    NULL,
    NULL,
    NULL,
    0,
    NULL,
    'pending'
  )
  RETURNING * INTO v_child;

  RETURN to_jsonb(v_child);
END
$function$;

CREATE OR REPLACE FUNCTION public.delete_factory_allocation_split(
  p_child_allocation_id uuid,
  p_unit_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_company_id uuid := public.current_company_id();
  v_child public.factory_allocations%ROWTYPE;
  v_parent public.factory_allocations%ROWTYPE;
BEGIN
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Sign in again.';
  END IF;
  IF p_unit_id IS NULL THEN
    RAISE EXCEPTION 'Select one manufacturing unit before deleting a split.';
  END IF;

  SELECT *
  INTO v_child
  FROM public.factory_allocations
  WHERE id = p_child_allocation_id
    AND company_id = v_company_id
    AND unit_id = p_unit_id
  FOR UPDATE;

  IF NOT FOUND OR v_child.parent_allocation_id IS NULL THEN
    RAISE EXCEPTION 'The selected split is unavailable in the active company and unit.';
  END IF;
  IF LOWER(COALESCE(v_child.status, 'pending')) <> 'pending'
     OR COALESCE(v_child.allocation_quantity, 0) > 0 THEN
    RAISE EXCEPTION 'Only an unallocated pending split can be deleted.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.production_plans
    WHERE factory_allocation_id = v_child.id
      AND company_id = v_company_id
  ) THEN
    RAISE EXCEPTION 'This split has a production plan and cannot be deleted.';
  END IF;

  SELECT *
  INTO v_parent
  FROM public.factory_allocations
  WHERE id = v_child.parent_allocation_id
    AND company_id = v_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The parent allocation is unavailable; the split was not deleted.';
  END IF;

  UPDATE public.factory_allocations
  SET order_quantity = COALESCE(order_quantity, 0) + COALESCE(v_child.order_quantity, 0)
  WHERE id = v_parent.id
    AND company_id = v_company_id;

  DELETE FROM public.factory_allocations
  WHERE id = v_child.id
    AND company_id = v_company_id;

  RETURN FOUND;
END
$function$;

REVOKE ALL ON FUNCTION public.create_factory_allocation_split(uuid, integer, uuid, uuid)
  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_factory_allocation_split(uuid, uuid)
  FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_factory_allocation_split(uuid, integer, uuid, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_factory_allocation_split(uuid, uuid)
  TO authenticated;
