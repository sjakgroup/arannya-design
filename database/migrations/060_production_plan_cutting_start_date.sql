DO $migration$
BEGIN
  IF to_regclass('public.production_plans') IS NULL THEN
    RAISE EXCEPTION 'The production_plans table must exist before migration 060.';
  END IF;
END
$migration$;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS cutting_start_date date;
