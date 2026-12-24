DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.departments') IS NULL THEN
    RAISE EXCEPTION 'The tenant-context function and public.departments table are required before migration 052.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'departments'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'public.departments.company_id is required for migration 052.';
  END IF;
END
$migration$;

ALTER TABLE public.departments
  ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

DO $factory_column$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'departments'
      AND column_name = 'factory_id'
  ) THEN
    ALTER TABLE public.departments
      ALTER COLUMN factory_id DROP NOT NULL;
  END IF;
END
$factory_column$;

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

DO $policy_cleanup$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'departments'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.departments', existing_policy.policyname);
  END LOOP;
END
$policy_cleanup$;

CREATE POLICY departments_company_isolation
  ON public.departments
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

REVOKE ALL ON public.departments FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.departments TO authenticated;

CREATE INDEX IF NOT EXISTS departments_company_name_idx
  ON public.departments (company_id, lower(name));

NOTIFY pgrst, 'reload schema';
