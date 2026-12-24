DO $migration$
BEGIN
  IF to_regclass('public.customers') IS NULL OR to_regclass('public.style_orders') IS NULL THEN
    RAISE EXCEPTION 'public.customers and public.style_orders must exist before this migration is run.';
  END IF;

  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'customers'
      AND column_name = 'company_id'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'style_orders'
      AND column_name = 'company_id'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'style_orders'
      AND column_name = 'customer_id'
  ) THEN
    RAISE EXCEPTION 'customers.company_id and style_orders.company_id/customer_id are required for customer departments.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.customer_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (length(trim(code)) > 0),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  description text,
  contact_person text,
  email text,
  phone text,
  categories text[] NOT NULL DEFAULT '{}',
  monthly_capacity integer NOT NULL DEFAULT 0 CHECK (monthly_capacity >= 0),
  annual_target integer NOT NULL DEFAULT 0 CHECK (annual_target >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);

ALTER TABLE public.customer_departments
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS contact_person text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS categories text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS monthly_capacity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS annual_target integer NOT NULL DEFAULT 0;

UPDATE public.customer_departments
SET code = 'DEPT-' || upper(substr(replace(id::text, '-', ''), 1, 8))
WHERE code IS NULL OR length(trim(code)) = 0;

ALTER TABLE public.customer_departments
  ALTER COLUMN code SET NOT NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'customer_departments_monthly_capacity_check'
      AND conrelid = 'public.customer_departments'::regclass
  ) THEN
    ALTER TABLE public.customer_departments
      ADD CONSTRAINT customer_departments_monthly_capacity_check
      CHECK (monthly_capacity >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'customer_departments_annual_target_check'
      AND conrelid = 'public.customer_departments'::regclass
  ) THEN
    ALTER TABLE public.customer_departments
      ADD CONSTRAINT customer_departments_annual_target_check
      CHECK (annual_target >= 0);
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS customer_departments_company_customer_code_uidx
  ON public.customer_departments (company_id, customer_id, lower(code));
CREATE UNIQUE INDEX IF NOT EXISTS customer_departments_company_customer_name_uidx
  ON public.customer_departments (company_id, customer_id, lower(name));
CREATE INDEX IF NOT EXISTS customer_departments_company_customer_idx
  ON public.customer_departments (company_id, customer_id);

ALTER TABLE public.customer_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_departments_company_isolation
  ON public.customer_departments;
CREATE POLICY customer_departments_company_isolation
  ON public.customer_departments
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.customer_departments TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_customer_department_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  customer_company_id uuid;
BEGIN
  SELECT customer.company_id
  INTO customer_company_id
  FROM public.customers AS customer
  WHERE customer.id = NEW.customer_id;

  IF customer_company_id IS NULL
     OR customer_company_id IS DISTINCT FROM NEW.company_id THEN
    RAISE EXCEPTION 'Select a customer that belongs to your company.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_customer_department_company() FROM PUBLIC, anon;
DROP TRIGGER IF EXISTS customer_departments_company_trigger ON public.customer_departments;
CREATE TRIGGER customer_departments_company_trigger
  BEFORE INSERT OR UPDATE OF customer_id, company_id ON public.customer_departments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_customer_department_company();

ALTER TABLE public.style_orders
  ADD COLUMN IF NOT EXISTS department_id uuid
    REFERENCES public.customer_departments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS style_orders_company_customer_department_idx
  ON public.style_orders (company_id, department_id);

CREATE OR REPLACE FUNCTION public.enforce_style_order_customer_department()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  department_company_id uuid;
  department_customer_id uuid;
  department_name text;
BEGIN
  IF NEW.department_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT department.company_id, department.customer_id, department.name
  INTO department_company_id, department_customer_id, department_name
  FROM public.customer_departments AS department
  WHERE department.id = NEW.department_id;

  IF department_company_id IS NULL
     OR department_company_id IS DISTINCT FROM NEW.company_id
     OR department_customer_id IS DISTINCT FROM NEW.customer_id THEN
    RAISE EXCEPTION 'Select a department that belongs to the selected customer and company.';
  END IF;

  IF auth.uid() IS NOT NULL
     AND NEW.company_id IS DISTINCT FROM public.current_company_id() THEN
    RAISE EXCEPTION 'Style Orders must belong to your signed-in company.';
  END IF;

  NEW.department := department_name;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_style_order_customer_department() FROM PUBLIC, anon;
DROP TRIGGER IF EXISTS style_orders_customer_department_trigger ON public.style_orders;
CREATE TRIGGER style_orders_customer_department_trigger
  BEFORE INSERT OR UPDATE OF department_id, customer_id, company_id ON public.style_orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_style_order_customer_department();

NOTIFY pgrst, 'reload schema';
