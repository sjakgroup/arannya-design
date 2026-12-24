DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 045.';
  END IF;

  IF to_regclass('public.companies') IS NULL
     OR to_regclass('public.customers') IS NULL
     OR to_regclass('public.customer_departments') IS NULL
     OR to_regclass('public.style_types') IS NULL THEN
    RAISE EXCEPTION 'companies, customers, customer_departments, and style_types must exist before migration 045.';
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS customers_company_id_id_uidx
  ON public.customers (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS customer_departments_company_customer_id_id_uidx
  ON public.customer_departments (company_id, customer_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS style_types_company_id_id_uidx
  ON public.style_types (company_id, id);

CREATE TABLE IF NOT EXISTS public.milestone_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  category text NOT NULL CHECK (length(trim(category)) > 0),
  department_name text NOT NULL DEFAULT '',
  default_offset_days integer NOT NULL DEFAULT 0 CHECK (default_offset_days BETWEEN 0 AND 120),
  default_direction text NOT NULL DEFAULT 'before'
    CHECK (default_direction IN ('before', 'after')),
  default_reference_date text NOT NULL DEFAULT 'PCD Date'
    CHECK (default_reference_date IN ('PCD Date', 'FOB Date')),
  required_by_default boolean NOT NULL DEFAULT true,
  default_for_new_card boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, name)
);

CREATE TABLE IF NOT EXISTS public.buyer_lead_time_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  department_id uuid,
  style_type_id uuid NOT NULL,
  pre_prod_days integer NOT NULL CHECK (pre_prod_days > 0),
  production_days integer NOT NULL CHECK (production_days > 0),
  finishing_dispatch_days integer NOT NULL CHECK (finishing_dispatch_days > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id, department_id)
    REFERENCES public.customer_departments (company_id, customer_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, style_type_id)
    REFERENCES public.style_types (company_id, id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS buyer_lead_time_cards_company_buyer_department_style_uidx
  ON public.buyer_lead_time_cards (company_id, customer_id, department_id, style_type_id)
  WHERE department_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS buyer_lead_time_cards_company_buyer_all_departments_style_uidx
  ON public.buyer_lead_time_cards (company_id, customer_id, style_type_id)
  WHERE department_id IS NULL;

CREATE INDEX IF NOT EXISTS buyer_lead_time_cards_company_customer_idx
  ON public.buyer_lead_time_cards (company_id, customer_id);

CREATE TABLE IF NOT EXISTS public.buyer_lead_time_card_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  card_id uuid NOT NULL,
  milestone_definition_id uuid NOT NULL,
  offset_days integer NOT NULL CHECK (offset_days BETWEEN 0 AND 120),
  direction text NOT NULL CHECK (direction IN ('before', 'after')),
  reference_date text NOT NULL CHECK (reference_date IN ('PCD Date', 'FOB Date')),
  is_required boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, card_id, milestone_definition_id),
  FOREIGN KEY (company_id, card_id)
    REFERENCES public.buyer_lead_time_cards (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, milestone_definition_id)
    REFERENCES public.milestone_definitions (company_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS milestone_definitions_company_active_order_idx
  ON public.milestone_definitions (company_id, is_active, display_order);

CREATE INDEX IF NOT EXISTS buyer_lead_time_card_milestones_company_card_idx
  ON public.buyer_lead_time_card_milestones (company_id, card_id, display_order);

ALTER TABLE public.milestone_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_lead_time_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_lead_time_card_milestones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS milestone_definitions_company_isolation
  ON public.milestone_definitions;
CREATE POLICY milestone_definitions_company_isolation
  ON public.milestone_definitions
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS buyer_lead_time_cards_company_isolation
  ON public.buyer_lead_time_cards;
CREATE POLICY buyer_lead_time_cards_company_isolation
  ON public.buyer_lead_time_cards
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS buyer_lead_time_card_milestones_company_isolation
  ON public.buyer_lead_time_card_milestones;
CREATE POLICY buyer_lead_time_card_milestones_company_isolation
  ON public.buyer_lead_time_card_milestones
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.milestone_definitions,
     public.buyer_lead_time_cards,
     public.buyer_lead_time_card_milestones
  TO authenticated;

CREATE OR REPLACE FUNCTION public.save_buyer_lead_time_card(
  p_card_id uuid,
  p_customer_id uuid,
  p_department_id uuid,
  p_style_type_id uuid,
  p_pre_prod_days integer,
  p_production_days integer,
  p_finishing_dispatch_days integer,
  p_status text,
  p_milestones jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  current_company uuid := public.current_company_id();
  saved_card_id uuid;
  milestone_item jsonb;
  milestone_id uuid;
  milestone_offset integer;
  milestone_direction text;
  milestone_reference text;
  milestone_required boolean;
  milestone_order integer := 0;
BEGIN
  IF current_company IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Please sign in again.';
  END IF;

  IF p_pre_prod_days IS NULL OR p_pre_prod_days <= 0
     OR p_production_days IS NULL OR p_production_days <= 0
     OR p_finishing_dispatch_days IS NULL OR p_finishing_dispatch_days <= 0 THEN
    RAISE EXCEPTION 'Each lead-time phase must be greater than zero days.';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('active', 'inactive') THEN
    RAISE EXCEPTION 'Choose a valid buyer lead-time card status.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.customers
    WHERE id = p_customer_id AND company_id = current_company AND is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Select an active buyer from your company Buyer master.';
  END IF;

  IF p_department_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customer_departments
    WHERE id = p_department_id
      AND customer_id = p_customer_id
      AND company_id = current_company
      AND is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Select an active department belonging to the selected buyer.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.style_types
    WHERE id = p_style_type_id
      AND company_id = current_company
      AND lower(status) = 'active'
  ) THEN
    RAISE EXCEPTION 'Select an active garment type from your company Style Types master.';
  END IF;

  IF p_milestones IS NULL OR jsonb_typeof(p_milestones) <> 'array' THEN
    RAISE EXCEPTION 'Milestone rules must be provided as a list.';
  END IF;

  IF p_card_id IS NULL THEN
    INSERT INTO public.buyer_lead_time_cards (
      company_id, customer_id, department_id, style_type_id,
      pre_prod_days, production_days, finishing_dispatch_days, status
    )
    VALUES (
      current_company, p_customer_id, p_department_id, p_style_type_id,
      p_pre_prod_days, p_production_days, p_finishing_dispatch_days, p_status
    )
    RETURNING id INTO saved_card_id;
  ELSE
    UPDATE public.buyer_lead_time_cards
    SET customer_id = p_customer_id,
        department_id = p_department_id,
        style_type_id = p_style_type_id,
        pre_prod_days = p_pre_prod_days,
        production_days = p_production_days,
        finishing_dispatch_days = p_finishing_dispatch_days,
        status = p_status,
        updated_at = now()
    WHERE id = p_card_id AND company_id = current_company
    RETURNING id INTO saved_card_id;

    IF saved_card_id IS NULL THEN
      RAISE EXCEPTION 'The buyer lead-time card was not found in your company.';
    END IF;
  END IF;

  DELETE FROM public.buyer_lead_time_card_milestones
  WHERE company_id = current_company AND card_id = saved_card_id;

  FOR milestone_item IN
    SELECT value FROM jsonb_array_elements(p_milestones)
  LOOP
    IF jsonb_typeof(milestone_item) <> 'object' THEN
      RAISE EXCEPTION 'Each milestone rule must be an object with timing values.';
    END IF;

    milestone_id := (milestone_item ->> 'milestone_id')::uuid;
    milestone_offset := (milestone_item ->> 'offset_days')::integer;
    milestone_direction := milestone_item ->> 'direction';
    milestone_reference := milestone_item ->> 'reference_date';
    milestone_required := (milestone_item ->> 'is_required')::boolean;

    IF milestone_id IS NULL
       OR milestone_offset IS NULL OR milestone_offset < 0 OR milestone_offset > 120
       OR milestone_direction IS NULL OR milestone_direction NOT IN ('before', 'after')
       OR milestone_reference IS NULL OR milestone_reference NOT IN ('PCD Date', 'FOB Date')
       OR milestone_required IS NULL THEN
      RAISE EXCEPTION 'One or more milestone rules contain invalid timing values.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.milestone_definitions
      WHERE id = milestone_id
        AND company_id = current_company
        AND is_active IS TRUE
    ) THEN
      RAISE EXCEPTION 'A selected milestone is not available in your company.';
    END IF;

    INSERT INTO public.buyer_lead_time_card_milestones (
      company_id, card_id, milestone_definition_id, offset_days,
      direction, reference_date, is_required, display_order
    )
    VALUES (
      current_company, saved_card_id, milestone_id, milestone_offset,
      milestone_direction, milestone_reference, milestone_required, milestone_order
    );
    milestone_order := milestone_order + 1;
  END LOOP;

  RETURN saved_card_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_buyer_lead_time_card(
  uuid, uuid, uuid, uuid, integer, integer, integer, text, jsonb
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_buyer_lead_time_card(
  uuid, uuid, uuid, uuid, integer, integer, integer, text, jsonb
) TO authenticated;

NOTIFY pgrst, 'reload schema';
