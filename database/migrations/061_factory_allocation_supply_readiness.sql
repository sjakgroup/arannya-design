DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Tenant context is required before migration 061.';
  END IF;

  IF to_regclass('public.factory_allocations') IS NULL THEN
    RAISE EXCEPTION 'The factory_allocations table must exist before migration 061.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.factory_allocations
    WHERE company_id IS NULL
  ) THEN
    RAISE EXCEPTION 'factory_allocations contains rows without company_id. Assign each row to its correct company before applying migration 061.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocations
  ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
  ALTER COLUMN company_id SET NOT NULL,
  ADD COLUMN IF NOT EXISTS unit_id uuid,
  ADD COLUMN IF NOT EXISTS fabric_cutting_status text,
  ADD COLUMN IF NOT EXISTS trims_status text,
  ADD COLUMN IF NOT EXISTS packing_status text,
  ADD COLUMN IF NOT EXISTS ppc_notification_type text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS ppc_notification_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS ppc_decided_at timestamptz,
  ADD COLUMN IF NOT EXISTS ppc_decided_by uuid;

DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'factory_allocations'
      AND column_name = 'factory_id'
  ) THEN
    EXECUTE '
      UPDATE public.factory_allocations
      SET unit_id = factory_id
      WHERE unit_id IS NULL
        AND factory_id IS NOT NULL
    ';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'factory_allocations'
      AND column_name = 'factory_capacity_master_id'
  ) THEN
    EXECUTE '
      UPDATE public.factory_allocations
      SET unit_id = factory_capacity_master_id
      WHERE unit_id IS NULL
        AND factory_capacity_master_id IS NOT NULL
    ';
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS factory_allocations_company_unit_idx
  ON public.factory_allocations (company_id, unit_id);

DO $migration$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'factory_allocations'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.factory_allocations', policy_record.policyname);
  END LOOP;
END
$migration$;

ALTER TABLE public.factory_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY factory_allocations_company_isolation
  ON public.factory_allocations
  FOR ALL
  TO authenticated
  USING (company_id = public.current_company_id())
  WITH CHECK (company_id = public.current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.factory_allocations TO authenticated;
