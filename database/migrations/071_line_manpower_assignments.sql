-- Line-level manpower assignments for the Smart Line Planner.
-- Headcount model: rows track how many workers of a designation are
-- assigned to a specific factory line for an allocation window.

CREATE TABLE IF NOT EXISTS public.line_manpower_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  factory_allocation_id uuid,
  floor_id uuid,
  factory_id uuid,
  line_number integer NOT NULL CHECK (line_number > 0),
  designation_id uuid NOT NULL,
  headcount integer NOT NULL CHECK (headcount > 0),
  assigned_on date NOT NULL DEFAULT current_date,
  released_on date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, factory_allocation_id)
    REFERENCES public.factory_allocations(company_id, id)
);

CREATE INDEX IF NOT EXISTS line_manpower_assignments_company_unit_idx
  ON public.line_manpower_assignments (company_id, unit_id);
CREATE INDEX IF NOT EXISTS line_manpower_assignments_allocation_idx
  ON public.line_manpower_assignments (company_id, factory_allocation_id);
CREATE INDEX IF NOT EXISTS line_manpower_assignments_line_idx
  ON public.line_manpower_assignments (company_id, unit_id, floor_id, line_number);

ALTER TABLE public.line_manpower_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS line_manpower_assignments_company_select
  ON public.line_manpower_assignments;
CREATE POLICY line_manpower_assignments_company_select
  ON public.line_manpower_assignments FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS line_manpower_assignments_company_insert
  ON public.line_manpower_assignments;
CREATE POLICY line_manpower_assignments_company_insert
  ON public.line_manpower_assignments FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS line_manpower_assignments_company_update
  ON public.line_manpower_assignments;
CREATE POLICY line_manpower_assignments_company_update
  ON public.line_manpower_assignments FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS line_manpower_assignments_company_delete
  ON public.line_manpower_assignments;
CREATE POLICY line_manpower_assignments_company_delete
  ON public.line_manpower_assignments FOR DELETE TO authenticated
  USING (company_id = (SELECT public.current_company_id()));
