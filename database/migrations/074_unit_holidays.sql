DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 074.';
  END IF;

  IF to_regclass('public.factory_capacity_master') IS NULL THEN
    RAISE EXCEPTION 'The factory_capacity_master table must exist before migration 074.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.unit_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  holiday_date date NOT NULL,
  holiday_name text NOT NULL CHECK (length(trim(holiday_name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'unit_holidays_company_unit_fk'
      AND conrelid = 'public.unit_holidays'::regclass
  ) THEN
    ALTER TABLE public.unit_holidays
      ADD CONSTRAINT unit_holidays_company_unit_fk
      FOREIGN KEY (company_id, unit_id)
      REFERENCES public.factory_capacity_master (company_id, id)
      ON DELETE CASCADE;
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS unit_holidays_company_unit_idx
  ON public.unit_holidays (company_id, unit_id);

CREATE UNIQUE INDEX IF NOT EXISTS unit_holidays_company_unit_date_uidx
  ON public.unit_holidays (company_id, unit_id, holiday_date);

ALTER TABLE public.unit_holidays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS unit_holidays_company_isolation ON public.unit_holidays;
CREATE POLICY unit_holidays_company_isolation
  ON public.unit_holidays
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.unit_holidays TO authenticated;
