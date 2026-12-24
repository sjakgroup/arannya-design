DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;

  IF to_regclass('public.production_plans') IS NULL THEN
    RAISE EXCEPTION 'The production_plans table was not found. Create it before running migration 013.';
  END IF;

  IF to_regclass('public.factory_allocations') IS NULL THEN
    RAISE EXCEPTION 'The factory_allocations table was not found. Create it before running migration 013.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'factory_allocations'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'factory_allocations.company_id is required before running migration 013.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_plans'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'production_plans.company_id is required before running migration 013.';
  END IF;

END
$migration$;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS factory_allocation_id uuid,
  ADD COLUMN IF NOT EXISTS daily_output integer,
  ADD COLUMN IF NOT EXISTS tailor_count integer,
  ADD COLUMN IF NOT EXISTS allocation_color text;

DO $migration$
DECLARE
  unresolved_ids text;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'production_plans'
      AND column_name = 'factory_allocation_id'
  ) THEN
    UPDATE public.production_plans AS plan
    SET company_id = allocation.company_id
    FROM public.factory_allocations AS allocation
    WHERE plan.company_id IS NULL
      AND plan.factory_allocation_id = allocation.id
      AND allocation.company_id IS NOT NULL;
  END IF;

  IF to_regclass('public.profiles') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'production_plans'
         AND column_name = 'created_by'
     )
     AND EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'profiles'
         AND column_name = 'id'
     )
     AND EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'profiles'
         AND column_name = 'company_id'
     ) THEN
    EXECUTE '
      UPDATE public.production_plans AS plan
      SET company_id = profile.company_id
      FROM public.profiles AS profile
      WHERE plan.company_id IS NULL
        AND plan.created_by::text = profile.id::text
        AND profile.company_id IS NOT NULL
    ';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.production_plans AS plan
    JOIN public.factory_allocations AS allocation
      ON allocation.id = plan.factory_allocation_id
    WHERE plan.company_id IS NOT NULL
      AND allocation.company_id IS DISTINCT FROM plan.company_id
  ) THEN
    RAISE EXCEPTION 'Some production plans are linked to factory allocations from a different company. Correct those links before rerunning migration 013.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.production_plans WHERE company_id IS NULL) THEN
    SELECT string_agg(id::text, ', ')
    INTO unresolved_ids
    FROM (
      SELECT id
      FROM public.production_plans
      WHERE company_id IS NULL
      ORDER BY id
      LIMIT 10
    ) AS unresolved;

    RAISE EXCEPTION 'Could not determine the company for production_plans row(s): %. Assign each row to its correct company, then rerun migration 013.', unresolved_ids;
  END IF;
END
$migration$;

ALTER TABLE public.production_plans
  ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
  ALTER COLUMN company_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS factory_allocations_company_id_id_uidx
  ON public.factory_allocations (company_id, id);

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'production_plans_factory_allocation_id_fkey'
      AND conrelid = 'public.production_plans'::regclass
  ) THEN
    ALTER TABLE public.production_plans
      ADD CONSTRAINT production_plans_factory_allocation_id_fkey
      FOREIGN KEY (company_id, factory_allocation_id)
      REFERENCES public.factory_allocations(company_id, id);
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS production_plans_company_allocation_idx
  ON public.production_plans (company_id, factory_allocation_id);

DO $migration$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'production_plans'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.production_plans', policy_record.policyname);
  END LOOP;
END
$migration$;

ALTER TABLE public.production_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_plans_company_select
  ON public.production_plans FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

CREATE POLICY production_plans_company_insert
  ON public.production_plans FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY production_plans_company_update
  ON public.production_plans FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY production_plans_company_delete
  ON public.production_plans FOR DELETE TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.production_plans TO authenticated;
