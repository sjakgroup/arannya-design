DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 034.';
  END IF;

  IF to_regclass('public.po_color_quantities') IS NULL THEN
    RAISE EXCEPTION 'The po_color_quantities table must exist before migration 034.';
  END IF;
END
$migration$;

ALTER TABLE public.po_color_quantities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert color quantities for their company"
  ON public.po_color_quantities;
CREATE POLICY "Users can insert color quantities for their company"
  ON public.po_color_quantities
  FOR INSERT
  TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS "Users can update color quantities for their company"
  ON public.po_color_quantities;
CREATE POLICY "Users can update color quantities for their company"
  ON public.po_color_quantities
  FOR UPDATE
  TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS "Users can view color quantities for their company"
  ON public.po_color_quantities;
CREATE POLICY "Users can view color quantities for their company"
  ON public.po_color_quantities
  FOR SELECT
  TO authenticated
  USING (company_id = (SELECT public.current_company_id()));
