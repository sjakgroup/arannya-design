CREATE OR REPLACE FUNCTION public.list_pending_companies()
RETURNS TABLE (
  id UUID,
  name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NULL
     OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) <> 'missionsjak2022@gmail.com' THEN
    RAISE EXCEPTION 'Only the configured Supervisor may view pending company registrations.';
  END IF;

  RETURN QUERY
  SELECT company.id, company.name, company.email, company.created_at
  FROM public.companies AS company
  WHERE company.approval_status = 'pending'
  ORDER BY company.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.list_pending_companies() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_pending_companies() TO authenticated;
