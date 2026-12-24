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
      AND table_name = 'customers'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'public.customers.company_id is required to scope season buyers to the current company.';
  END IF;

  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'style_orders'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'public.style_orders.company_id is required for tenant-scoped season links.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  name varchar(255) NOT NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  year integer,
  start_date date,
  end_date date,
  status varchar(50) NOT NULL DEFAULT 'upcoming',
  customers integer NOT NULL DEFAULT 0,
  description text,
  created_by uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS year integer,
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date,
  ADD COLUMN IF NOT EXISTS status varchar(50) NOT NULL DEFAULT 'upcoming',
  ADD COLUMN IF NOT EXISTS customers integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $migration$
DECLARE
  company_column_type text;
BEGIN
  SELECT udt_name
  INTO company_column_type
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'seasons'
    AND column_name = 'company_id';

  IF company_column_type IS DISTINCT FROM 'uuid' THEN
    RAISE EXCEPTION 'public.seasons.company_id must be uuid. Preserve and map existing season data before applying this migration.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.seasons WHERE company_id IS NULL) THEN
    RAISE EXCEPTION 'Some public.seasons rows have no company_id. Assign each season to its correct company before applying this migration.';
  END IF;
END
$migration$;

ALTER TABLE public.seasons
  ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
  ALTER COLUMN company_id SET NOT NULL,
  ALTER COLUMN year DROP NOT NULL,
  ALTER COLUMN start_date DROP NOT NULL,
  ALTER COLUMN end_date DROP NOT NULL;

CREATE INDEX IF NOT EXISTS seasons_company_name_idx
  ON public.seasons (company_id, name);
CREATE INDEX IF NOT EXISTS seasons_company_customer_idx
  ON public.seasons (company_id, customer_id);

ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;

DO $migration$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'seasons'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.seasons', policy_record.policyname);
  END LOOP;
END
$migration$;

CREATE POLICY seasons_company_select
  ON public.seasons FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

CREATE POLICY seasons_company_insert
  ON public.seasons FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY seasons_company_update
  ON public.seasons FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY seasons_company_delete
  ON public.seasons FOR DELETE TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.seasons TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_season_customer_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  customer_company_id text;
BEGIN
  IF NEW.customer_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT customer.company_id::text
  INTO customer_company_id
  FROM public.customers AS customer
  WHERE customer.id = NEW.customer_id;

  IF customer_company_id IS NULL
     OR customer_company_id IS DISTINCT FROM NEW.company_id::text THEN
    RAISE EXCEPTION 'Select a customer that belongs to your company.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_season_customer_company() FROM PUBLIC, anon;
DROP TRIGGER IF EXISTS seasons_customer_company_trigger ON public.seasons;
CREATE TRIGGER seasons_customer_company_trigger
  BEFORE INSERT OR UPDATE OF customer_id, company_id ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.enforce_season_customer_company();

ALTER TABLE public.style_orders
  ADD COLUMN IF NOT EXISTS season_id uuid;

CREATE OR REPLACE FUNCTION public.enforce_style_order_season_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  season_company_id text;
BEGIN
  IF NEW.season_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT season.company_id::text
  INTO season_company_id
  FROM public.seasons AS season
  WHERE season.id = NEW.season_id;

  IF season_company_id IS NULL
     OR season_company_id IS DISTINCT FROM NEW.company_id::text THEN
    RAISE EXCEPTION 'Select a season that belongs to your company.';
  END IF;

  IF auth.uid() IS NOT NULL
     AND NEW.company_id::text IS DISTINCT FROM public.current_company_id()::text THEN
    RAISE EXCEPTION 'Style Orders must belong to your signed-in company.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_style_order_season_company() FROM PUBLIC, anon;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'style_orders_season_id_fkey'
      AND conrelid = 'public.style_orders'::regclass
  ) THEN
    ALTER TABLE public.style_orders
      ADD CONSTRAINT style_orders_season_id_fkey
      FOREIGN KEY (season_id)
      REFERENCES public.seasons(id)
      ON DELETE SET NULL;
  END IF;
END
$migration$;

DROP TRIGGER IF EXISTS style_orders_season_company_trigger ON public.style_orders;
CREATE TRIGGER style_orders_season_company_trigger
  BEFORE INSERT OR UPDATE OF season_id, company_id ON public.style_orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_style_order_season_company();

CREATE INDEX IF NOT EXISTS style_orders_company_season_id_idx
  ON public.style_orders (company_id, season_id);

WITH unique_season_matches AS (
  SELECT
    style_order.id AS style_order_id,
    (array_agg(season.id))[1] AS season_id
  FROM public.style_orders AS style_order
  JOIN public.seasons AS season
    ON season.company_id::text = style_order.company_id::text
   AND lower(btrim(season.name)) = lower(btrim(style_order.season))
  WHERE style_order.season_id IS NULL
  GROUP BY style_order.id
  HAVING count(*) = 1
)
UPDATE public.style_orders AS style_order
SET season_id = match.season_id
FROM unique_season_matches AS match
WHERE style_order.id = match.style_order_id;

NOTIFY pgrst, 'reload schema';
