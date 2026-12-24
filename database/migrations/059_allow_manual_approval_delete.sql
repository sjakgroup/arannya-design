DO $migration$
BEGIN
  IF to_regclass('public.style_order_approvals') IS NULL THEN
    RAISE EXCEPTION 'style_order_approvals is required before migration 059.';
  END IF;
END
$migration$;

GRANT DELETE ON TABLE public.style_order_approvals TO authenticated;

NOTIFY pgrst, 'reload schema';
