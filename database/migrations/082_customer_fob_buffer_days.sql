DO $migration$
BEGIN
  IF to_regclass('public.customers') IS NULL THEN
    RAISE EXCEPTION 'Run the customer master migration before migration 082.';
  END IF;
END
$migration$;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS fob_buffer_days integer;

UPDATE public.customers
SET fob_buffer_days = 7
WHERE fob_buffer_days IS NULL;

ALTER TABLE public.customers
  ALTER COLUMN fob_buffer_days SET DEFAULT 7,
  ALTER COLUMN fob_buffer_days SET NOT NULL;

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_fob_buffer_days_check,
  ADD CONSTRAINT customers_fob_buffer_days_check
    CHECK (fob_buffer_days >= 0);

NOTIFY pgrst, 'reload schema';
