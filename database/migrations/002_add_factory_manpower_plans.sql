CREATE TABLE IF NOT EXISTS public.factory_manpower_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT current_company_id(),
  unit_id uuid NOT NULL,
  factory_allocation_id uuid NOT NULL,
  style_order_id uuid,
  style_number text NOT NULL,
  color text NOT NULL,
  helper_count integer NOT NULL DEFAULT 0 CHECK (helper_count >= 0),
  checker_count integer NOT NULL DEFAULT 0 CHECK (checker_count >= 0),
  pressman_count integer NOT NULL DEFAULT 0 CHECK (pressman_count >= 0),
  tailor_grade_a integer NOT NULL DEFAULT 0 CHECK (tailor_grade_a >= 0),
  tailor_grade_a_plus integer NOT NULL DEFAULT 0 CHECK (tailor_grade_a_plus >= 0),
  tailor_grade_a_double_plus integer NOT NULL DEFAULT 0 CHECK (tailor_grade_a_double_plus >= 0),
  tailor_grade_b integer NOT NULL DEFAULT 0 CHECK (tailor_grade_b >= 0),
  tailor_grade_c integer NOT NULL DEFAULT 0 CHECK (tailor_grade_c >= 0),
  tailor_total integer GENERATED ALWAYS AS (
    tailor_grade_a
    + tailor_grade_a_plus
    + tailor_grade_a_double_plus
    + tailor_grade_b
    + tailor_grade_c
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, factory_allocation_id)
);

CREATE INDEX IF NOT EXISTS factory_manpower_plans_company_unit_idx
  ON public.factory_manpower_plans (company_id, unit_id);

ALTER TABLE public.factory_manpower_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS factory_manpower_plans_company_isolation
  ON public.factory_manpower_plans;
CREATE POLICY factory_manpower_plans_company_isolation
  ON public.factory_manpower_plans
  FOR ALL
  USING (company_id = current_company_id())
  WITH CHECK (company_id = current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.factory_manpower_plans TO authenticated;
