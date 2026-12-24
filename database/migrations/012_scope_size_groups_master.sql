DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.size_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid,
  name text NOT NULL,
  sizes text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.size_groups
  ADD COLUMN IF NOT EXISTS company_id uuid,
  ADD COLUMN IF NOT EXISTS unit_id uuid,
  ADD COLUMN IF NOT EXISTS sizes text[],
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM public.size_groups WHERE company_id IS NULL) THEN
    RAISE EXCEPTION 'size_groups contains rows without company_id. Assign each row to its correct company before rerunning migration 012.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.size_groups
    WHERE sizes IS NULL OR cardinality(sizes) = 0
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'size_groups'
      AND column_name = 'description'
  ) THEN
    EXECUTE $sql$
      UPDATE public.size_groups
      SET sizes = ARRAY(
        SELECT btrim(size)
        FROM unnest(string_to_array(regexp_replace(description, '^Sizes:\s*', '', 'i'), ',')) AS size
        WHERE btrim(size) <> ''
      )
      WHERE (sizes IS NULL OR cardinality(sizes) = 0)
        AND description ILIKE 'Sizes:%'
    $sql$;
  END IF;
END
$migration$;

UPDATE public.size_groups
SET sizes = '{}'
WHERE sizes IS NULL;

ALTER TABLE public.size_groups
  ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
  ALTER COLUMN company_id SET NOT NULL,
  ALTER COLUMN sizes SET DEFAULT '{}',
  ALTER COLUMN sizes SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_size_groups_company_unit
  ON public.size_groups (company_id, unit_id);

DO $migration$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'size_groups'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.size_groups', policy_record.policyname);
  END LOOP;
END
$migration$;

ALTER TABLE public.size_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY size_groups_company_select
  ON public.size_groups FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

CREATE POLICY size_groups_company_insert
  ON public.size_groups FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY size_groups_company_update
  ON public.size_groups FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY size_groups_company_delete
  ON public.size_groups FOR DELETE TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.size_groups TO authenticated;

ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS size_group_id uuid REFERENCES public.size_groups(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS size_group_sizes text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_purchase_orders_company_size_group
  ON public.purchase_orders (company_id, size_group_id);

UPDATE public.purchase_orders AS po
SET size_group_id = sg.id,
    size_group_sizes = sg.sizes
FROM public.size_groups AS sg
WHERE po.size_group_id IS NULL
  AND po.company_id = sg.company_id
  AND po.size_group = sg.name;
