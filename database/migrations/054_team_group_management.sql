DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regprocedure('public.current_user_has_company_permission(text)') IS NULL THEN
    RAISE EXCEPTION 'Tenant context and company permission functions are required before migration 054.';
  END IF;

  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.system_roles') IS NULL
     OR to_regclass('public.customers') IS NULL
     OR to_regclass('public.customer_departments') IS NULL THEN
    RAISE EXCEPTION 'Profiles, system roles, customers, and customer departments must exist before migration 054.';
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_company_id_id_uidx
  ON public.profiles (company_id, id);

CREATE TABLE IF NOT EXISTS public.team_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 500),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS team_groups_company_name_uidx
  ON public.team_groups (company_id, lower(name));
CREATE INDEX IF NOT EXISTS team_groups_company_unit_idx
  ON public.team_groups (company_id, unit_id);

CREATE TABLE IF NOT EXISTS public.team_group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  team_group_id uuid NOT NULL,
  user_id uuid NOT NULL,
  is_lead boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id),
  FOREIGN KEY (company_id, team_group_id)
    REFERENCES public.team_groups (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, user_id)
    REFERENCES public.profiles (company_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS team_group_members_one_lead_uidx
  ON public.team_group_members (company_id, team_group_id)
  WHERE is_lead IS TRUE;
CREATE INDEX IF NOT EXISTS team_group_members_company_unit_idx
  ON public.team_group_members (company_id, unit_id);
CREATE INDEX IF NOT EXISTS team_group_members_company_team_idx
  ON public.team_group_members (company_id, team_group_id);

CREATE TABLE IF NOT EXISTS public.team_group_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  team_group_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  department_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, team_group_id)
    REFERENCES public.team_groups (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id, department_id)
    REFERENCES public.customer_departments (company_id, customer_id, id) ON DELETE CASCADE,
  UNIQUE (company_id, department_id)
);

CREATE INDEX IF NOT EXISTS team_group_departments_company_unit_idx
  ON public.team_group_departments (company_id, unit_id);
CREATE INDEX IF NOT EXISTS team_group_departments_company_team_idx
  ON public.team_group_departments (company_id, team_group_id);

ALTER TABLE public.team_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_group_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS team_groups_company_read ON public.team_groups;
CREATE POLICY team_groups_company_read
  ON public.team_groups FOR SELECT TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('team_management_view')
      OR public.current_user_has_company_permission('team_management')
    )
  );

DROP POLICY IF EXISTS team_groups_company_insert ON public.team_groups;
CREATE POLICY team_groups_company_insert
  ON public.team_groups FOR INSERT TO authenticated
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_add')
  );

DROP POLICY IF EXISTS team_groups_company_update ON public.team_groups;
CREATE POLICY team_groups_company_update
  ON public.team_groups FOR UPDATE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_edit')
  )
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_edit')
  );

DROP POLICY IF EXISTS team_groups_company_delete ON public.team_groups;
CREATE POLICY team_groups_company_delete
  ON public.team_groups FOR DELETE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_delete')
  );

DROP POLICY IF EXISTS team_group_members_company_read ON public.team_group_members;
CREATE POLICY team_group_members_company_read
  ON public.team_group_members FOR SELECT TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('team_management_view')
      OR public.current_user_has_company_permission('team_management')
    )
  );

DROP POLICY IF EXISTS team_group_members_company_insert ON public.team_group_members;
CREATE POLICY team_group_members_company_insert
  ON public.team_group_members FOR INSERT TO authenticated
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_add')
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = user_id
        AND profile.company_id = (SELECT public.current_company_id())
        AND COALESCE(profile.is_active, true)
    )
  );

DROP POLICY IF EXISTS team_group_members_company_update ON public.team_group_members;
CREATE POLICY team_group_members_company_update
  ON public.team_group_members FOR UPDATE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_edit')
  )
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_edit')
  );

DROP POLICY IF EXISTS team_group_members_company_delete ON public.team_group_members;
CREATE POLICY team_group_members_company_delete
  ON public.team_group_members FOR DELETE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_delete')
  );

DROP POLICY IF EXISTS team_group_departments_company_read ON public.team_group_departments;
CREATE POLICY team_group_departments_company_read
  ON public.team_group_departments FOR SELECT TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('team_management_view')
      OR public.current_user_has_company_permission('team_management')
    )
  );

DROP POLICY IF EXISTS team_group_departments_company_insert ON public.team_group_departments;
CREATE POLICY team_group_departments_company_insert
  ON public.team_group_departments FOR INSERT TO authenticated
  WITH CHECK (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_add')
  );

DROP POLICY IF EXISTS team_group_departments_company_delete ON public.team_group_departments;
CREATE POLICY team_group_departments_company_delete
  ON public.team_group_departments FOR DELETE TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND public.current_user_has_company_permission('team_management_delete')
  );

REVOKE ALL ON public.team_groups, public.team_group_members, public.team_group_departments FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.team_groups, public.team_group_members, public.team_group_departments
  TO authenticated;

CREATE OR REPLACE FUNCTION public.create_team_group(
  p_name text,
  p_description text DEFAULT '',
  p_is_active boolean DEFAULT true,
  p_lead_user_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  current_company uuid;
  new_team_group_id uuid;
  team_name text := btrim(COALESCE(p_name, ''));
  team_description text := btrim(COALESCE(p_description, ''));
BEGIN
  current_company := public.current_company_id();
  IF auth.uid() IS NULL OR current_company IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Please sign in again.';
  END IF;
  IF NOT public.current_user_has_company_permission('team_management_add') THEN
    RAISE EXCEPTION 'You do not have permission to create team groups.';
  END IF;
  IF length(team_name) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Team group name is required and must be 120 characters or fewer.';
  END IF;
  IF length(team_description) > 500 THEN
    RAISE EXCEPTION 'Team group description must be 500 characters or fewer.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.team_groups
    WHERE company_id = current_company
      AND lower(name) = lower(team_name)
  ) THEN
    RAISE EXCEPTION 'A team group with this name already exists in your company.';
  END IF;
  IF p_lead_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_lead_user_id
      AND company_id = current_company
      AND COALESCE(is_active, true)
  ) THEN
    RAISE EXCEPTION 'Select an active team lead from your company.';
  END IF;
  IF p_lead_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.team_group_members
    WHERE company_id = current_company AND user_id = p_lead_user_id
  ) THEN
    RAISE EXCEPTION 'This user is already assigned to a team group.';
  END IF;

  INSERT INTO public.team_groups (company_id, name, description, is_active)
  VALUES (current_company, team_name, team_description, COALESCE(p_is_active, true))
  RETURNING id INTO new_team_group_id;

  IF p_lead_user_id IS NOT NULL THEN
    INSERT INTO public.team_group_members (company_id, team_group_id, user_id, is_lead)
    VALUES (current_company, new_team_group_id, p_lead_user_id, true);
  END IF;

  RETURN new_team_group_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_team_group_lead(p_member_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  current_company uuid;
  target_team_group uuid;
BEGIN
  current_company := public.current_company_id();
  IF auth.uid() IS NULL OR current_company IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Please sign in again.';
  END IF;
  IF NOT public.current_user_has_company_permission('team_management_edit') THEN
    RAISE EXCEPTION 'You do not have permission to change a team lead.';
  END IF;

  SELECT team_group_id INTO target_team_group
  FROM public.team_group_members
  WHERE id = p_member_id AND company_id = current_company;
  IF target_team_group IS NULL THEN
    RAISE EXCEPTION 'The selected team member could not be found in your company.';
  END IF;

  UPDATE public.team_group_members
  SET is_lead = false
  WHERE company_id = current_company
    AND team_group_id = target_team_group
    AND is_lead IS TRUE;

  UPDATE public.team_group_members
  SET is_lead = true
  WHERE id = p_member_id AND company_id = current_company;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_team_group(text, text, boolean, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_team_group_lead(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_team_group(text, text, boolean, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_team_group_lead(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
