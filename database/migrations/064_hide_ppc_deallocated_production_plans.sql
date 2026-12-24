DO $migration$
BEGIN
  IF to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.factory_allocation_ppc_decisions') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 013 and 063 before migration 064.';
  END IF;
END
$migration$;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS ppc_deallocated_at timestamptz;

CREATE OR REPLACE FUNCTION public.mark_ppc_deallocated_production_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.decision = 'approved_deallocate' THEN
    UPDATE public.production_plans
    SET factory_allocation_id = NULL,
        ppc_deallocated_at = NEW.decided_at
    WHERE factory_allocation_id = NEW.factory_allocation_id
      AND company_id = NEW.company_id;
  END IF;
  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.mark_ppc_deallocated_production_plan() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS factory_allocation_ppc_plan_deallocation
  ON public.factory_allocation_ppc_decisions;
CREATE TRIGGER factory_allocation_ppc_plan_deallocation
  AFTER INSERT ON public.factory_allocation_ppc_decisions
  FOR EACH ROW
  EXECUTE FUNCTION public.mark_ppc_deallocated_production_plan();
