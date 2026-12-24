DO $migration$
BEGIN
  IF to_regclass('public.production_plans') IS NULL THEN
    RAISE EXCEPTION 'The production_plans table must exist before migration 044.';
  END IF;
END
$migration$;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS calendar_days integer CHECK (calendar_days >= 0),
  ADD COLUMN IF NOT EXISTS total_labor_cost numeric(14, 2) CHECK (total_labor_cost >= 0),
  ADD COLUMN IF NOT EXISTS plan_summary jsonb NOT NULL DEFAULT '{}'::jsonb;
