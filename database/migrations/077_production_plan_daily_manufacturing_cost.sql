DO $migration$
BEGIN
  IF to_regclass('public.production_plans') IS NULL THEN
    RAISE EXCEPTION 'The production_plans table must exist before migration 077.';
  END IF;
END
$migration$;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS daily_manufacturing_cost numeric(14, 2)
  CHECK (daily_manufacturing_cost >= 0);
