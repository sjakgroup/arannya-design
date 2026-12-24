DO $migration$
BEGIN
  IF to_regclass('public.style_orders') IS NULL THEN
    RAISE EXCEPTION 'public.style_orders must exist before this migration is run.';
  END IF;

  IF to_regclass('public.customers') IS NULL THEN
    RAISE EXCEPTION 'public.customers must exist before this migration is run.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'style_orders'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'public.style_orders.company_id is required before this migration is run.';
  END IF;

  ALTER TABLE public.style_orders
    ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS style_image_back text,
    ADD COLUMN IF NOT EXISTS style_image_side text;

  CREATE INDEX IF NOT EXISTS idx_style_orders_company_customer
    ON public.style_orders (company_id, customer_id);
END
$migration$;
