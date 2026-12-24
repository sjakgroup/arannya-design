DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 017.';
  END IF;

  IF to_regclass('public.po_color_quantities') IS NULL THEN
    RAISE EXCEPTION 'The po_color_quantities table must exist before migration 017.';
  END IF;
END
$migration$;

ALTER TABLE public.po_color_quantities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS po_color_quantities_company_delete ON public.po_color_quantities;

CREATE POLICY po_color_quantities_company_delete
  ON public.po_color_quantities FOR DELETE TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT DELETE ON public.po_color_quantities TO authenticated;
