DO $migration$
BEGIN
  IF to_regclass('public.milestone_definitions') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 045 and 046 before migration 047.';
  END IF;
END
$migration$;

ALTER TABLE public.milestone_definitions
  ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false;

ALTER TABLE public.milestone_definitions
  DROP CONSTRAINT IF EXISTS milestone_definitions_default_offset_days_check;

ALTER TABLE public.milestone_definitions
  ADD CONSTRAINT milestone_definitions_default_offset_days_check
  CHECK (default_offset_days BETWEEN 0 AND 365);

UPDATE public.milestone_definitions
SET is_system = true
WHERE name IN ('PPM (Pre-Production Meeting)', 'Shipment');

NOTIFY pgrst, 'reload schema';
