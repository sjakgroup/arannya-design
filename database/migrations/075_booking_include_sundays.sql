DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Tenant context is required before migration 075.';
  END IF;
  IF to_regclass('public.factory_allocations') IS NULL THEN
    RAISE EXCEPTION 'The factory_allocations table must exist before migration 075.';
  END IF;
  IF to_regclass('public.production_plans') IS NULL THEN
    RAISE EXCEPTION 'The production_plans table must exist before migration 075.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocations
  ADD COLUMN IF NOT EXISTS include_sundays boolean NOT NULL DEFAULT false;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS include_sundays boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS factory_allocations_company_unit_sunday_idx
  ON public.factory_allocations (company_id, unit_id, include_sundays);
