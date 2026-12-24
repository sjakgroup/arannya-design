DO $migration$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regprocedure('public.current_company_id()') IS NULL
     OR to_regprocedure('public.current_user_has_company_permission(text)') IS NULL THEN
    RAISE EXCEPTION 'Profiles and tenant permission functions are required before migration 055.';
  END IF;
END
$migration$;

DROP POLICY IF EXISTS "Authenticated users can view profiles" ON public.profiles;
CREATE POLICY "Authenticated users can view profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    company_id = (SELECT public.current_company_id())
    AND (
      id = auth.uid()
      OR public.current_user_has_company_permission('user_management_view')
      OR public.current_user_has_company_permission('user_management')
      OR public.current_user_has_company_permission('team_management_view')
      OR public.current_user_has_company_permission('team_management')
    )
  );
