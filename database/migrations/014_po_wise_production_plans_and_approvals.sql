DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 014.';
  END IF;

  IF to_regclass('public.companies') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.purchase_orders') IS NULL THEN
    RAISE EXCEPTION 'The companies, production_plans, and purchase_orders tables must exist before migration 014.';
  END IF;
END
$migration$;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS po_wise_planning_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS purchase_order_id uuid,
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS approval_comment text,
  ADD COLUMN IF NOT EXISTS approval_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'production_plans_approval_status_check'
      AND conrelid = 'public.production_plans'::regclass
  ) THEN
    ALTER TABLE public.production_plans
      ADD CONSTRAINT production_plans_approval_status_check
      CHECK (approval_status IN ('draft', 'pending', 'approved', 'rejected', 'changes_requested'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'purchase_orders'
      AND indexname = 'purchase_orders_company_id_id_uidx'
  ) THEN
    CREATE UNIQUE INDEX purchase_orders_company_id_id_uidx
      ON public.purchase_orders (company_id, id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'production_plans_company_purchase_order_fkey'
      AND conrelid = 'public.production_plans'::regclass
  ) THEN
    ALTER TABLE public.production_plans
      ADD CONSTRAINT production_plans_company_purchase_order_fkey
      FOREIGN KEY (company_id, purchase_order_id)
      REFERENCES public.purchase_orders (company_id, id);
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS production_plans_company_po_approval_idx
  ON public.production_plans (company_id, purchase_order_id, approval_status);
