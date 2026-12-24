DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 024.';
  END IF;

  IF to_regclass('public.customers') IS NULL
     OR to_regclass('public.style_orders') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.production_plans') IS NULL
     OR to_regclass('public.invoices') IS NULL THEN
    RAISE EXCEPTION 'customers, style_orders, factory_capacity_master, factory_allocations, production_plans, and invoices must exist before migration 024.';
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS customers_company_id_id_uidx
  ON public.customers (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS style_orders_company_id_id_uidx
  ON public.style_orders (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS factory_capacity_master_company_id_id_uidx
  ON public.factory_capacity_master (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS factory_allocations_company_id_id_uidx
  ON public.factory_allocations (company_id, id);

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS customer_id uuid,
  ADD COLUMN IF NOT EXISTS destination_country text;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'invoices_company_customer_fkey'
      AND conrelid = 'public.invoices'::regclass
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT invoices_company_customer_fkey
      FOREIGN KEY (company_id, customer_id)
      REFERENCES public.customers (company_id, id)
      ON DELETE RESTRICT;
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS invoices_company_customer_date_idx
  ON public.invoices (company_id, customer_id, invoice_date);

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS original_pcd_date date,
  ADD COLUMN IF NOT EXISTS revised_pcd_date date,
  ADD COLUMN IF NOT EXISTS pcd_revision_reason text;

CREATE TABLE IF NOT EXISTS public.style_order_material_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  style_order_id uuid NOT NULL,
  material_category text NOT NULL
    CHECK (material_category IN ('fabric', 'trims', 'lace', 'other')),
  material_name text NOT NULL CHECK (length(trim(material_name)) > 0),
  required_quantity numeric(14, 3) NOT NULL CHECK (required_quantity >= 0),
  unit_of_measure text NOT NULL CHECK (length(trim(unit_of_measure)) > 0),
  expected_arrival_date date,
  accountable_team text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, unit_id, id),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, style_order_id)
    REFERENCES public.style_orders (company_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS style_order_material_requirements_company_unit_idx
  ON public.style_order_material_requirements (company_id, unit_id);

CREATE INDEX IF NOT EXISTS style_order_material_requirements_company_order_idx
  ON public.style_order_material_requirements (company_id, style_order_id);

CREATE TABLE IF NOT EXISTS public.goods_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  grn_number text NOT NULL CHECK (length(trim(grn_number)) > 0),
  receipt_date date NOT NULL,
  supplier_name text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, unit_id, grn_number),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS goods_receipts_company_unit_idx
  ON public.goods_receipts (company_id, unit_id);

CREATE TABLE IF NOT EXISTS public.goods_receipt_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  goods_receipt_id uuid NOT NULL,
  material_requirement_id uuid NOT NULL,
  received_quantity numeric(14, 3) NOT NULL CHECK (received_quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, goods_receipt_id)
    REFERENCES public.goods_receipts (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, unit_id, material_requirement_id)
    REFERENCES public.style_order_material_requirements (company_id, unit_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS goods_receipt_lines_company_unit_idx
  ON public.goods_receipt_lines (company_id, unit_id);

CREATE INDEX IF NOT EXISTS goods_receipt_lines_company_requirement_idx
  ON public.goods_receipt_lines (company_id, material_requirement_id);

CREATE TABLE IF NOT EXISTS public.daily_production_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  factory_allocation_id uuid NOT NULL,
  production_date date NOT NULL,
  shift_code text NOT NULL DEFAULT 'all',
  actual_output integer NOT NULL CHECK (actual_output >= 0),
  rejected_output integer NOT NULL DEFAULT 0 CHECK (rejected_output >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, factory_allocation_id, production_date, shift_code),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, factory_allocation_id)
    REFERENCES public.factory_allocations (company_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS daily_production_logs_company_unit_idx
  ON public.daily_production_logs (company_id, unit_id);

CREATE INDEX IF NOT EXISTS daily_production_logs_company_date_idx
  ON public.daily_production_logs (company_id, production_date);

CREATE TABLE IF NOT EXISTS public.sample_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  sample_number text NOT NULL CHECK (length(trim(sample_number)) > 0),
  customer_id uuid NOT NULL,
  style_order_id uuid,
  sample_type text NOT NULL CHECK (length(trim(sample_type)) > 0),
  sample_status text NOT NULL DEFAULT 'requested'
    CHECK (sample_status IN ('requested', 'in_progress', 'submitted', 'approved', 'rejected', 'converted', 'cancelled')),
  sample_date date NOT NULL,
  sample_cost numeric(14, 2) NOT NULL CHECK (sample_cost >= 0),
  sample_currency text NOT NULL CHECK (sample_currency ~ '^[A-Z]{3}$'),
  converted_at date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, unit_id, sample_number),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, style_order_id)
    REFERENCES public.style_orders (company_id, id)
    ON DELETE SET NULL (style_order_id)
);

CREATE INDEX IF NOT EXISTS sample_records_company_unit_idx
  ON public.sample_records (company_id, unit_id);

CREATE INDEX IF NOT EXISTS sample_records_company_customer_date_idx
  ON public.sample_records (company_id, customer_id, sample_date);

CREATE INDEX IF NOT EXISTS sample_records_company_order_idx
  ON public.sample_records (company_id, style_order_id);

DO $migration$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'style_order_material_requirements',
    'goods_receipts',
    'goods_receipt_lines',
    'daily_production_logs',
    'sample_records'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', table_name || '_company_isolation', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (company_id = (SELECT public.current_company_id())) WITH CHECK (company_id = (SELECT public.current_company_id()))',
      table_name || '_company_isolation',
      table_name
    );
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', table_name);
  END LOOP;
END
$migration$;
