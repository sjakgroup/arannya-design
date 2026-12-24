DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 015.';
  END IF;

  IF to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.purchase_orders') IS NULL THEN
    RAISE EXCEPTION 'The factory_allocations and purchase_orders tables must exist before migration 015.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'factory_allocations'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'factory_allocations.company_id is required before running migration 015.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'purchase_orders'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'purchase_orders.company_id is required before running migration 015.';
  END IF;
END
$migration$;

ALTER TABLE public.factory_allocations
  ADD COLUMN IF NOT EXISTS purchase_order_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_company_id_id_uidx
  ON public.purchase_orders (company_id, id);

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'factory_allocations'
      AND indexname = 'factory_allocations_company_id_id_uidx'
  ) THEN
    CREATE UNIQUE INDEX factory_allocations_company_id_id_uidx
      ON public.factory_allocations (company_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'factory_allocations_company_purchase_order_fkey'
      AND conrelid = 'public.factory_allocations'::regclass
  ) THEN
    ALTER TABLE public.factory_allocations
      ADD CONSTRAINT factory_allocations_company_purchase_order_fkey
      FOREIGN KEY (company_id, purchase_order_id)
      REFERENCES public.purchase_orders (company_id, id);
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS factory_allocations_company_po_idx
  ON public.factory_allocations (company_id, purchase_order_id);
