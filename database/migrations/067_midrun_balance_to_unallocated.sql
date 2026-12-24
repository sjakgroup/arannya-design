DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regprocedure('public.hold_factory_allocation_midrun_balance(uuid, integer, date, uuid, text, text, text, text)') IS NULL
     OR to_regclass('public.factory_allocation_midrun_holds') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 001 and 065 before migration 067.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocation_midrun_holds
  DROP CONSTRAINT IF EXISTS factory_allocation_midrun_holds_status_check;

ALTER TABLE public.factory_allocation_midrun_holds
  ADD CONSTRAINT factory_allocation_midrun_holds_status_check
  CHECK (status IN ('on_hold', 'fabric_ready', 'resumed', 'swapped', 'returned_to_unallocated'));

CREATE OR REPLACE FUNCTION public.hold_factory_allocation_midrun_balance_unallocated(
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
  v_result jsonb;
  v_hold_id uuid;
  v_balance_allocation_id uuid;
  v_hold public.factory_allocation_midrun_holds%ROWTYPE;
  v_balance_allocation public.factory_allocations%ROWTYPE;
BEGIN
  v_result := public.hold_factory_allocation_midrun_balance(
    p_allocation_id,
    p_produced_quantity,
    p_hold_effective_date,
    p_unit_id,
    p_style_number,
    p_color,
    p_buyer_name,
    p_line_label
  );
  v_hold_id := (v_result #>> '{hold,id}')::uuid;
  v_balance_allocation_id := (v_result #>> '{held_allocation,id}')::uuid;

  UPDATE public.factory_allocations
  SET status = 'pending',
      ppc_notification_status = 'balance_from_hold',
      notes = CONCAT_WS(E'\n', NULLIF(BTRIM(notes), ''),
        'Balance from mid-run hold; available for a fresh planning cycle.')
  WHERE id = v_balance_allocation_id
    AND company_id = public.current_company_id()
  RETURNING * INTO v_balance_allocation;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The held balance could not be returned to Unallocated Styles.';
  END IF;

  UPDATE public.factory_allocation_midrun_holds
  SET status = 'returned_to_unallocated'
  WHERE id = v_hold_id
    AND company_id = public.current_company_id()
  RETURNING * INTO v_hold;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The mid-run hold record could not be updated.';
  END IF;

  RETURN jsonb_set(
    jsonb_set(v_result, '{hold}', to_jsonb(v_hold), true),
    '{held_allocation}',
    to_jsonb(v_balance_allocation),
    true
  );
END
$function$;

REVOKE ALL ON FUNCTION public.hold_factory_allocation_midrun_balance_unallocated(uuid, integer, date, uuid, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hold_factory_allocation_midrun_balance_unallocated(uuid, integer, date, uuid, text, text, text, text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
