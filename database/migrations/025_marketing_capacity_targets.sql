DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 025.';
  END IF;

  IF to_regclass('public.customers') IS NULL
     OR to_regclass('public.customer_departments') IS NULL
     OR to_regclass('public.factory_capacity_master') IS NULL THEN
    RAISE EXCEPTION 'customers, customer_departments, and factory_capacity_master must exist before migration 025.';
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS customers_company_id_id_uidx
  ON public.customers (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS factory_capacity_master_company_id_id_uidx
  ON public.factory_capacity_master (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS customer_departments_company_customer_id_id_uidx
  ON public.customer_departments (company_id, customer_id, id);

CREATE TABLE IF NOT EXISTS public.marketing_capacity_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  department_id uuid,
  target_month date NOT NULL CHECK (extract(day FROM target_month) = 1),
  offered_quantity integer NOT NULL DEFAULT 0 CHECK (offered_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id, department_id)
    REFERENCES public.customer_departments (company_id, customer_id, id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS marketing_capacity_targets_customer_month_uidx
  ON public.marketing_capacity_targets (company_id, unit_id, customer_id, target_month)
  WHERE department_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS marketing_capacity_targets_department_month_uidx
  ON public.marketing_capacity_targets (company_id, unit_id, customer_id, department_id, target_month)
  WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS marketing_capacity_targets_company_unit_idx
  ON public.marketing_capacity_targets (company_id, unit_id);

CREATE INDEX IF NOT EXISTS marketing_capacity_targets_company_customer_month_idx
  ON public.marketing_capacity_targets (company_id, customer_id, target_month);

ALTER TABLE public.marketing_capacity_targets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_capacity_targets_company_isolation
  ON public.marketing_capacity_targets;
CREATE POLICY marketing_capacity_targets_company_isolation
  ON public.marketing_capacity_targets
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.marketing_capacity_targets TO authenticated;

NOTIFY pgrst, 'reload schema';
