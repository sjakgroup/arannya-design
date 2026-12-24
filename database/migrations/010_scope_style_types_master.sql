DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.style_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(50) NOT NULL,
  name varchar(255) NOT NULL,
  production_lead_time integer NOT NULL DEFAULT 30 CHECK (production_lead_time > 0),
  display_order integer NOT NULL DEFAULT 0,
  status varchar(20) NOT NULL DEFAULT 'active',
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.style_types
  ADD COLUMN IF NOT EXISTS code varchar(50),
  ADD COLUMN IF NOT EXISTS name varchar(255),
  ADD COLUMN IF NOT EXISTS production_lead_time integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS company_id uuid,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id);

DO $migration$
DECLARE
  policy_record record;
  constraint_record record;
BEGIN
  IF EXISTS (SELECT 1 FROM public.style_types WHERE company_id IS NULL) THEN
    RAISE EXCEPTION 'style_types has rows without company_id. Assign each existing row to its correct company before rerunning this migration.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.style_types WHERE code IS NULL OR name IS NULL) THEN
    RAISE EXCEPTION 'style_types has rows without code or name. Correct those rows before rerunning this migration.';
  END IF;

  ALTER TABLE public.style_types
    ALTER COLUMN code SET NOT NULL,
    ALTER COLUMN name SET NOT NULL,
    ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
    ALTER COLUMN company_id SET NOT NULL;

  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.style_types'::regclass
      AND contype = 'u'
      AND conkey = ARRAY[
        (SELECT attnum FROM pg_attribute
         WHERE attrelid = 'public.style_types'::regclass AND attname = 'code')
      ]::smallint[]
  LOOP
    EXECUTE format('ALTER TABLE public.style_types DROP CONSTRAINT %I', constraint_record.conname);
  END LOOP;

  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'style_types'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.style_types', policy_record.policyname);
  END LOOP;

  ALTER TABLE public.style_types ENABLE ROW LEVEL SECURITY;

  CREATE POLICY style_types_company_select
    ON public.style_types FOR SELECT TO authenticated
    USING (company_id = (SELECT public.current_company_id()));

  CREATE POLICY style_types_company_insert
    ON public.style_types FOR INSERT TO authenticated
    WITH CHECK (company_id = (SELECT public.current_company_id()));

  CREATE POLICY style_types_company_update
    ON public.style_types FOR UPDATE TO authenticated
    USING (company_id = (SELECT public.current_company_id()))
    WITH CHECK (company_id = (SELECT public.current_company_id()));

  CREATE POLICY style_types_company_delete
    ON public.style_types FOR DELETE TO authenticated
    USING (company_id = (SELECT public.current_company_id()));
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_style_types_company_code
  ON public.style_types (company_id, code);

CREATE INDEX IF NOT EXISTS idx_style_types_company_id
  ON public.style_types (company_id);
