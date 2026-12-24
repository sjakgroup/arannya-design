DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Tenant context is required before migration 079.';
  END IF;

  IF to_regclass('public.factory_allocations') IS NULL THEN
    RAISE EXCEPTION 'The factory_allocations table must exist before migration 079.';
  END IF;

  IF to_regclass('public.units') IS NULL THEN
    RAISE EXCEPTION 'The units floor master table must exist before migration 079.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.daily_production_actuals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  factory_allocation_id uuid NOT NULL
    REFERENCES public.factory_allocations (id) ON DELETE CASCADE,
  floor_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  production_date date NOT NULL,
  actual_hours integer NOT NULL CHECK (actual_hours BETWEEN 1 AND 14),
  actual_manpower integer NOT NULL CHECK (actual_manpower >= 0),
  actual_output integer NOT NULL DEFAULT 0 CHECK (actual_output >= 0),
  rework_pcs integer NOT NULL DEFAULT 0 CHECK (rework_pcs >= 0),
  hourly_output jsonb NOT NULL DEFAULT '[0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb
    CHECK (jsonb_typeof(hourly_output) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_production_actuals_scope_unique
    UNIQUE (company_id, unit_id, factory_allocation_id, floor_id, line_number, production_date)
);

CREATE INDEX IF NOT EXISTS daily_production_actuals_company_unit_idx
  ON public.daily_production_actuals (company_id, unit_id);

CREATE INDEX IF NOT EXISTS daily_production_actuals_allocation_date_idx
  ON public.daily_production_actuals (company_id, unit_id, factory_allocation_id, production_date);

ALTER TABLE public.daily_production_actuals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS daily_production_actuals_company_isolation
  ON public.daily_production_actuals;
CREATE POLICY daily_production_actuals_company_isolation
  ON public.daily_production_actuals
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.daily_production_actuals TO authenticated;
