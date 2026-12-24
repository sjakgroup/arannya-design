DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Tenant context is required before migration 063.';
  END IF;

  IF to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 001, 013, and 061 before migration 063.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocations
  ADD COLUMN IF NOT EXISTS ppc_decision_reason text;

CREATE TABLE IF NOT EXISTS public.factory_allocation_ppc_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  factory_allocation_id uuid NOT NULL,
  style_number text NOT NULL,
  allocation_color text,
  buyer_name text,
  line_label text,
  decision text NOT NULL CHECK (decision IN ('approved_deallocate', 'kept_running')),
  reason text NOT NULL,
  decided_by uuid,
  decided_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.factory_allocation_ppc_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS factory_allocation_ppc_decisions_company_select
  ON public.factory_allocation_ppc_decisions;
CREATE POLICY factory_allocation_ppc_decisions_company_select
  ON public.factory_allocation_ppc_decisions FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS factory_allocation_ppc_decisions_company_insert
  ON public.factory_allocation_ppc_decisions;
CREATE POLICY factory_allocation_ppc_decisions_company_insert
  ON public.factory_allocation_ppc_decisions FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

REVOKE ALL ON public.factory_allocation_ppc_decisions FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.factory_allocation_ppc_decisions TO authenticated;

CREATE INDEX IF NOT EXISTS factory_allocation_ppc_decisions_company_unit_idx
  ON public.factory_allocation_ppc_decisions (company_id, unit_id);

CREATE OR REPLACE FUNCTION public.decide_factory_allocation_ppc(
  p_allocation_id uuid,
  p_decision text,
  p_decision_reason text,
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
  v_allocation public.factory_allocations%ROWTYPE;
  v_user_id uuid := auth.uid();
  v_decided_at timestamptz := now();
  v_unit_name text;
  v_allocation_factory_name text;
BEGIN
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Sign in again.';
  END IF;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'PPC reviewer information is unavailable. Sign in again.';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approved_deallocate', 'kept_running') THEN
    RAISE EXCEPTION 'Choose whether to deallocate the line or keep it running.';
  END IF;
  IF p_unit_id IS NULL THEN
    RAISE EXCEPTION 'Select a manufacturing unit before saving the PPC decision.';
  END IF;
  SELECT unit_name
  INTO v_unit_name
  FROM public.factory_capacity_master
  WHERE id = p_unit_id
    AND company_id = v_company_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected manufacturing unit is unavailable in this company.';
  END IF;
  IF NULLIF(BTRIM(p_decision_reason), '') IS NULL THEN
    RAISE EXCEPTION 'The material-shortage reason is required for the PPC audit.';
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
    v_allocation_factory_name := BTRIM(REGEXP_REPLACE(
      COALESCE(v_allocation.factory_name, ''),
      '\s+\(.*$',
      ''
    ));
    IF LOWER(v_allocation_factory_name) <> LOWER(BTRIM(v_unit_name)) THEN
      RAISE EXCEPTION 'The selected allocation is not assigned to the active manufacturing unit.';
    END IF;
  END IF;
  IF NOT (
    (v_allocation.ppc_notification_type = 'shortage'
      AND v_allocation.ppc_notification_status = 'pending')
    OR
    (v_allocation.ppc_notification_type = 'partial'
      AND v_allocation.ppc_notification_status = 'acknowledged')
  ) THEN
    RAISE EXCEPTION 'This PPC notification is not awaiting a Keep Running or Deallocate decision.';
  END IF;

  UPDATE public.factory_allocations
  SET ppc_notification_status = p_decision,
      ppc_decision_reason = BTRIM(p_decision_reason),
      ppc_decided_by = v_user_id,
  ppc_decided_at = v_decided_at,
  unit_id = COALESCE(unit_id, p_unit_id),
      status = CASE WHEN p_decision = 'approved_deallocate' THEN 'dropped' ELSE status END,
      allocation_quantity = CASE WHEN p_decision = 'approved_deallocate' THEN 0 ELSE allocation_quantity END,
      lines_required = CASE WHEN p_decision = 'approved_deallocate' THEN 0 ELSE lines_required END,
      daily_output = CASE WHEN p_decision = 'approved_deallocate' THEN 0 ELSE daily_output END
  WHERE id = p_allocation_id
    AND company_id = v_company_id
  RETURNING * INTO v_allocation;

  INSERT INTO public.factory_allocation_ppc_decisions (
    company_id,
    unit_id,
    factory_allocation_id,
    style_number,
    allocation_color,
    buyer_name,
    line_label,
    decision,
    reason,
    decided_by,
    decided_at
  ) VALUES (
    v_company_id,
    p_unit_id,
    p_allocation_id,
    COALESCE(NULLIF(BTRIM(p_style_number), ''), 'Style not specified'),
    NULLIF(BTRIM(p_color), ''),
    NULLIF(BTRIM(p_buyer_name), ''),
    NULLIF(BTRIM(p_line_label), ''),
    p_decision,
    BTRIM(p_decision_reason),
    v_user_id,
    v_decided_at
  );

  IF p_decision = 'approved_deallocate' THEN
    UPDATE public.production_plans
    SET factory_allocation_id = NULL
    WHERE factory_allocation_id = p_allocation_id
      AND company_id = v_company_id;
  END IF;

  RETURN TO_JSONB(v_allocation);
END
$function$;

REVOKE ALL ON FUNCTION public.decide_factory_allocation_ppc(uuid, text, text, uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_factory_allocation_ppc(uuid, text, text, uuid, text, text, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
