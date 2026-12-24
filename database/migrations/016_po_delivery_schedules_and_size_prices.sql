DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 016.';
  END IF;

  IF to_regclass('public.purchase_orders') IS NULL
     OR to_regclass('public.po_color_quantities') IS NULL THEN
    RAISE EXCEPTION 'The purchase_orders and po_color_quantities tables must exist before migration 016.';
  END IF;
END
$migration$;

ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS size_prices jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.po_delivery_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid,
  purchase_order_id uuid NOT NULL,
  color text,
  location text,
  delivery_date date,
  size_quantities jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_quantity integer NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT po_delivery_schedules_company_po_fkey
    FOREIGN KEY (company_id, purchase_order_id)
    REFERENCES public.purchase_orders (company_id, id)
    ON DELETE CASCADE,
  CONSTRAINT po_delivery_schedules_size_quantities_object
    CHECK (jsonb_typeof(size_quantities) = 'object')
);

CREATE INDEX IF NOT EXISTS po_delivery_schedules_company_unit_idx
  ON public.po_delivery_schedules (company_id, unit_id);

CREATE INDEX IF NOT EXISTS po_delivery_schedules_company_po_date_idx
  ON public.po_delivery_schedules (company_id, purchase_order_id, delivery_date);

INSERT INTO public.po_delivery_schedules (
  company_id,
  purchase_order_id,
  color,
  location,
  delivery_date,
  size_quantities,
  total_quantity
)
SELECT
  po.company_id,
  po.id,
  quantities.color,
  quantities.location,
  po.ex_factory_date,
  COALESCE(quantities.size_quantities, '{}'::jsonb),
  GREATEST(COALESCE(quantities.total_quantity, 0), 0)
FROM public.po_color_quantities AS quantities
JOIN public.purchase_orders AS po
  ON po.id = quantities.po_id
 AND po.company_id = quantities.company_id
WHERE NOT EXISTS (
  SELECT 1
  FROM public.po_delivery_schedules AS schedule
  WHERE schedule.company_id = po.company_id
    AND schedule.purchase_order_id = po.id
    AND schedule.color IS NOT DISTINCT FROM quantities.color
    AND schedule.location IS NOT DISTINCT FROM quantities.location
    AND schedule.delivery_date IS NOT DISTINCT FROM po.ex_factory_date
);

ALTER TABLE public.po_delivery_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS po_delivery_schedules_company_select ON public.po_delivery_schedules;
DROP POLICY IF EXISTS po_delivery_schedules_company_insert ON public.po_delivery_schedules;
DROP POLICY IF EXISTS po_delivery_schedules_company_update ON public.po_delivery_schedules;
DROP POLICY IF EXISTS po_delivery_schedules_company_delete ON public.po_delivery_schedules;

CREATE POLICY po_delivery_schedules_company_select
  ON public.po_delivery_schedules FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

CREATE POLICY po_delivery_schedules_company_insert
  ON public.po_delivery_schedules FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY po_delivery_schedules_company_update
  ON public.po_delivery_schedules FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

CREATE POLICY po_delivery_schedules_company_delete
  ON public.po_delivery_schedules FOR DELETE TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.po_delivery_schedules TO authenticated;
