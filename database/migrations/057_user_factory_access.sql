DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regprocedure('public.current_user_has_company_permission(text)') IS NULL THEN
    RAISE EXCEPTION 'Tenant context and company permission functions are required before migration 057.';
  END IF;

  IF to_regclass('public.companies') IS NULL
     OR to_regclass('public.profiles') IS NULL
     OR to_regclass('public.factories') IS NULL THEN
    RAISE EXCEPTION 'Companies, profiles, and factories must exist before migration 057.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_factory_access'
  ) AND (
    NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_factory_access' AND column_name = 'company_id'
    )
    OR NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_factory_access' AND column_name = 'unit_id'
    )
  ) THEN
    RAISE EXCEPTION 'A legacy user_factory_access table exists. Review and migrate its records to a company-scoped schema before applying migration 057.';
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_company_id_id_uidx
  ON public.profiles (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS factories_company_id_id_uidx
  ON public.factories (company_id, id);

CREATE TABLE IF NOT EXISTS public.user_factory_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  user_id uuid NOT NULL,
  factory_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (company_id, user_id, factory_id),
  FOREIGN KEY (company_id, user_id)
    REFERENCES public.profiles (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, factory_id)
    REFERENCES public.factories (company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS user_factory_access_company_unit_idx
  ON public.user_factory_access (company_id, unit_id);
CREATE INDEX IF NOT EXISTS user_factory_access_company_user_idx
  ON public.user_factory_access (company_id, user_id);
CREATE INDEX IF NOT EXISTS user_factory_access_company_factory_idx
  ON public.user_factory_access (company_id, factory_id);

ALTER TABLE public.user_factory_access ENABLE ROW LEVEL SECURITY;

DO $migration$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_factory_access'
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.user_factory_access',
      existing_policy.policyname
    );
  END LOOP;
END
$migration$;

DROP POLICY IF EXISTS user_factory_access_company_select ON public.user_factory_access;
CREATE POLICY user_factory_access_company_select
  ON public.user_factory_access FOR SELECT TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      user_id = (SELECT auth.uid())
      OR public.current_user_has_company_permission('factory_management')
      OR public.current_user_has_company_permission('user_management_view')
    )
  );

DROP POLICY IF EXISTS user_factory_access_company_insert ON public.user_factory_access;
CREATE POLICY user_factory_access_company_insert
  ON public.user_factory_access FOR INSERT TO authenticated
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('factory_management')
      OR public.current_user_has_company_permission('user_management_add')
    )
  );

DROP POLICY IF EXISTS user_factory_access_company_update ON public.user_factory_access;
CREATE POLICY user_factory_access_company_update
  ON public.user_factory_access FOR UPDATE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('factory_management')
      OR public.current_user_has_company_permission('user_management_edit')
    )
  )
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('factory_management')
      OR public.current_user_has_company_permission('user_management_edit')
    )
  );

DROP POLICY IF EXISTS user_factory_access_company_delete ON public.user_factory_access;
CREATE POLICY user_factory_access_company_delete
  ON public.user_factory_access FOR DELETE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('factory_management')
      OR public.current_user_has_company_permission('user_management_delete')
      OR public.current_user_has_company_permission('user_management_edit')
    )
  );

REVOKE ALL ON public.user_factory_access FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_factory_access TO authenticated;

NOTIFY pgrst, 'reload schema';
