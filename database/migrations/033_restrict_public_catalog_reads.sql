-- Keep the global role and screen catalogs readable to signed-in users only.
DROP POLICY IF EXISTS "Public read access to roles" ON public.roles;
DROP POLICY IF EXISTS "Authenticated users can view roles" ON public.roles;
CREATE POLICY "Authenticated users can view roles"
  ON public.roles
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read access to screens" ON public.screens;
DROP POLICY IF EXISTS "Authenticated users can view screens" ON public.screens;
CREATE POLICY "Authenticated users can view screens"
  ON public.screens
  FOR SELECT
  TO authenticated
  USING (true);
