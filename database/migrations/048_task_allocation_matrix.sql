DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before migration 048.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.task_allocation_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  task_type text NOT NULL CHECK (task_type IN ('approval')),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  section text NOT NULL CHECK (length(trim(section)) > 0),
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, task_type, name)
);

CREATE INDEX IF NOT EXISTS task_allocation_tasks_company_unit_idx
  ON public.task_allocation_tasks (company_id, unit_id);
CREATE INDEX IF NOT EXISTS task_allocation_tasks_company_type_active_idx
  ON public.task_allocation_tasks (company_id, task_type, is_active, display_order);

ALTER TABLE public.task_allocation_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_allocation_tasks_company_isolation
  ON public.task_allocation_tasks;
CREATE POLICY task_allocation_tasks_company_isolation
  ON public.task_allocation_tasks
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.task_allocation_tasks
  TO authenticated;

INSERT INTO public.task_allocation_tasks
  (company_id, task_type, name, section, display_order)
SELECT company.id, 'approval', task.name, task.section, task.display_order
FROM public.companies AS company
CROSS JOIN (VALUES
  ('Pre-Costing & Margin Sign-off', 'COMMERCIAL & COSTING APPROVALS', 10),
  ('Buyer PO & Price Variance Approval', 'COMMERCIAL & COSTING APPROVALS', 20),
  ('BOM & Fabric Consumption Lock', 'COMMERCIAL & COSTING APPROVALS', 30),
  ('Style Production Plan Approval', 'PRODUCTION & QUALITY APPROVALS', 40),
  ('Grade Fit & PP Sample Sign-off', 'PRODUCTION & QUALITY APPROVALS', 50),
  ('Overtime & Line Shift Approval', 'PRODUCTION & QUALITY APPROVALS', 60),
  ('Final AQL & Dispatch Release', 'PRODUCTION & QUALITY APPROVALS', 70)
) AS task(name, section, display_order)
ON CONFLICT (company_id, task_type, name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.task_allocation_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  unit_id uuid,
  task_type text NOT NULL CHECK (task_type IN ('milestone', 'approval')),
  task_id text NOT NULL CHECK (length(trim(task_id)) > 0),
  customer_id uuid NOT NULL,
  department_id uuid NOT NULL,
  responsible_department_id uuid,
  assignee_user_id uuid,
  assignee_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, task_type, task_id, customer_id, department_id),
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id, department_id)
    REFERENCES public.customer_departments (company_id, customer_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, responsible_department_id)
    REFERENCES public.departments (company_id, id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS task_allocation_assignments_company_unit_idx
  ON public.task_allocation_assignments (company_id, unit_id);
CREATE INDEX IF NOT EXISTS task_allocation_assignments_company_matrix_idx
  ON public.task_allocation_assignments (company_id, task_type, customer_id, department_id);

ALTER TABLE public.task_allocation_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_allocation_assignments_company_isolation
  ON public.task_allocation_assignments;
CREATE POLICY task_allocation_assignments_company_isolation
  ON public.task_allocation_assignments
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.task_allocation_assignments
  TO authenticated;

NOTIFY pgrst, 'reload schema';
