CREATE OR REPLACE FUNCTION public.current_user_company_permission_keys()
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT COALESCE((
    SELECT CASE jsonb_typeof(assigned_role.permissions)
      WHEN 'array' THEN ARRAY(
        SELECT jsonb_array_elements_text(assigned_role.permissions)
      )
      WHEN 'object' THEN ARRAY(
        SELECT permission_entry.key
        FROM jsonb_each(assigned_role.permissions) AS permission_entry
        WHERE permission_entry.value = 'true'::jsonb
      )
      ELSE ARRAY[]::text[]
    END
    FROM public.profiles AS profile
    JOIN public.system_roles AS assigned_role
      ON assigned_role.company_id = profile.company_id
     AND (
       lower(btrim(assigned_role.id::text)) = lower(btrim(profile.role::text))
       OR lower(btrim(assigned_role.name)) = lower(btrim(profile.role::text))
       OR lower(btrim(COALESCE(assigned_role.key, ''))) = lower(btrim(profile.role::text))
     )
    WHERE profile.id = auth.uid()
      AND profile.company_id = (SELECT public.current_company_id())
      AND COALESCE(profile.is_active, true)
      AND (SELECT public.current_company_is_approved())
    LIMIT 1
  ), ARRAY[]::text[])
$function$;

CREATE OR REPLACE FUNCTION public.current_user_has_company_permission(permission_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT permission_key = ANY(public.current_user_company_permission_keys())
      OR 'all' = ANY(public.current_user_company_permission_keys())
$function$;

CREATE OR REPLACE FUNCTION public.current_user_can_assign_company_role(target_role_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH actor AS (
    SELECT public.current_user_company_permission_keys() AS permissions
  ),
  target_role AS (
    SELECT CASE jsonb_typeof(assigned_role.permissions)
      WHEN 'array' THEN ARRAY(
        SELECT jsonb_array_elements_text(assigned_role.permissions)
      )
      WHEN 'object' THEN ARRAY(
        SELECT permission_entry.key
        FROM jsonb_each(assigned_role.permissions) AS permission_entry
        WHERE permission_entry.value = 'true'::jsonb
      )
      ELSE ARRAY[]::text[]
    END AS permissions
    FROM public.system_roles AS assigned_role
    WHERE assigned_role.company_id = (SELECT public.current_company_id())
      AND assigned_role.id::text = target_role_id
    LIMIT 1
  )
  SELECT EXISTS (
    SELECT 1
    FROM actor
    CROSS JOIN target_role
    WHERE 'all' = ANY(actor.permissions)
       OR (
         NOT ('all' = ANY(target_role.permissions))
         AND target_role.permissions <@ actor.permissions
       )
  )
$function$;

REVOKE ALL ON FUNCTION public.current_user_company_permission_keys() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_user_has_company_permission(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_user_can_assign_company_role(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_has_company_permission(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_can_assign_company_role(text) TO authenticated;

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

DROP POLICY IF EXISTS "Admin can insert profiles" ON public.profiles;
CREATE POLICY "Admin can insert profiles"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      public.current_user_has_company_permission('user_management_add')
      OR public.current_user_has_company_permission('user_management')
    )
    AND company_id = (SELECT public.current_company_id())
    AND public.current_user_can_assign_company_role(role::text)
  );

DROP POLICY IF EXISTS "Admin can update profiles" ON public.profiles;
CREATE POLICY "Admin can update profiles"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      public.current_user_has_company_permission('user_management_edit')
      OR public.current_user_has_company_permission('user_management')
    )
  )
  WITH CHECK (
    (
      public.current_user_has_company_permission('user_management_edit')
      OR public.current_user_has_company_permission('user_management')
    )
    AND company_id = (SELECT public.current_company_id())
  );

DROP POLICY IF EXISTS "Admin can view all profiles" ON public.profiles;
ALTER POLICY "Authenticated users can view profiles"
  ON public.profiles
  TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      id = auth.uid()
      OR public.current_user_has_company_permission('user_management_view')
      OR public.current_user_has_company_permission('user_management')
    )
  );

CREATE OR REPLACE FUNCTION public.guard_profile_authority_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Profile IDs cannot be changed.';
  END IF;

  IF (to_jsonb(NEW) -> 'auth_user_id') IS DISTINCT FROM (to_jsonb(OLD) -> 'auth_user_id')
     OR (to_jsonb(NEW) -> 'is_admin_created') IS DISTINCT FROM
        (to_jsonb(OLD) -> 'is_admin_created') THEN
    RAISE EXCEPTION 'Authentication profile metadata cannot be changed directly.';
  END IF;

  IF NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    RAISE EXCEPTION 'A profile cannot be moved to another company.';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     AND NOT (
       (
         public.current_user_has_company_permission('user_management_edit')
         OR public.current_user_has_company_permission('user_management')
       )
       AND public.current_user_can_assign_company_role(NEW.role::text)
     ) THEN
    RAISE EXCEPTION 'You are not allowed to assign this company role.';
  END IF;

  IF (
       NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.location_access IS DISTINCT FROM OLD.location_access
     )
     AND NOT (
       public.current_user_has_company_permission('user_management_edit')
       OR public.current_user_has_company_permission('user_management')
     ) THEN
    RAISE EXCEPTION 'You are not allowed to change profile access.';
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.guard_profile_authority_updates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guard_profile_authority_updates() TO authenticated;

DROP TRIGGER IF EXISTS guard_profile_authority_updates ON public.profiles;
CREATE TRIGGER guard_profile_authority_updates
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_authority_updates();
