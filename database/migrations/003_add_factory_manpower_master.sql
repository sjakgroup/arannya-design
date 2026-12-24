CREATE TABLE IF NOT EXISTS public.manpower_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT current_company_id(),
  unit_id uuid NOT NULL,
  parent_department_id uuid,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, unit_id, id),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, unit_id, parent_department_id)
    REFERENCES public.manpower_departments (company_id, unit_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS manpower_departments_company_unit_idx
  ON public.manpower_departments (company_id, unit_id);

CREATE UNIQUE INDEX IF NOT EXISTS manpower_departments_root_name_uidx
  ON public.manpower_departments (company_id, unit_id, lower(name))
  WHERE parent_department_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS manpower_departments_child_name_uidx
  ON public.manpower_departments (company_id, unit_id, parent_department_id, lower(name))
  WHERE parent_department_id IS NOT NULL;

ALTER TABLE public.manpower_departments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS manpower_departments_company_isolation
  ON public.manpower_departments;
CREATE POLICY manpower_departments_company_isolation
  ON public.manpower_departments
  FOR ALL
  USING (company_id = current_company_id())
  WITH CHECK (company_id = current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.manpower_departments TO authenticated;

CREATE TABLE IF NOT EXISTS public.manpower_designations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT current_company_id(),
  unit_id uuid NOT NULL,
  department_id uuid NOT NULL,
  designation_name text NOT NULL CHECK (length(trim(designation_name)) > 0),
  is_tailor_grade boolean NOT NULL DEFAULT false,
  grade_label text,
  monthly_base_salary numeric(12, 2) NOT NULL DEFAULT 0 CHECK (monthly_base_salary >= 0),
  working_days_per_month integer NOT NULL DEFAULT 26 CHECK (working_days_per_month BETWEEN 1 AND 31),
  shift_hours_per_day numeric(4, 2) NOT NULL DEFAULT 8 CHECK (shift_hours_per_day > 0 AND shift_hours_per_day <= 24),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, unit_id, id),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, unit_id, department_id)
    REFERENCES public.manpower_departments (company_id, unit_id, id)
    ON DELETE RESTRICT,
  CHECK (
    (is_tailor_grade AND grade_label IS NOT NULL AND length(trim(grade_label)) > 0)
    OR NOT is_tailor_grade
  )
);

CREATE INDEX IF NOT EXISTS manpower_designations_company_unit_idx
  ON public.manpower_designations (company_id, unit_id);

CREATE UNIQUE INDEX IF NOT EXISTS manpower_designations_name_uidx
  ON public.manpower_designations (company_id, unit_id, department_id, lower(designation_name));

ALTER TABLE public.manpower_designations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS manpower_designations_company_isolation
  ON public.manpower_designations;
CREATE POLICY manpower_designations_company_isolation
  ON public.manpower_designations
  FOR ALL
  USING (company_id = current_company_id())
  WITH CHECK (company_id = current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.manpower_designations TO authenticated;

CREATE TABLE IF NOT EXISTS public.manpower_employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT current_company_id(),
  unit_id uuid NOT NULL,
  designation_id uuid NOT NULL,
  employee_code text NOT NULL CHECK (length(trim(employee_code)) > 0),
  employee_name text NOT NULL CHECK (length(trim(employee_name)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  joined_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, unit_id, id),
  UNIQUE (company_id, unit_id, employee_code),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, unit_id, designation_id)
    REFERENCES public.manpower_designations (company_id, unit_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS manpower_employees_company_unit_idx
  ON public.manpower_employees (company_id, unit_id);

CREATE INDEX IF NOT EXISTS manpower_employees_company_unit_designation_idx
  ON public.manpower_employees (company_id, unit_id, designation_id);

ALTER TABLE public.manpower_employees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS manpower_employees_company_isolation
  ON public.manpower_employees;
CREATE POLICY manpower_employees_company_isolation
  ON public.manpower_employees
  FOR ALL
  USING (company_id = current_company_id())
  WITH CHECK (company_id = current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.manpower_employees TO authenticated;

ALTER TABLE public.factory_manpower_plans
  ADD COLUMN IF NOT EXISTS designation_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_manufacturing_cost numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_manufacturing_cost numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS per_piece_manufacturing_cost numeric(14, 4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'factory_manpower_plans_designation_counts_object_check'
      AND conrelid = 'public.factory_manpower_plans'::regclass
  ) THEN
    ALTER TABLE public.factory_manpower_plans
      ADD CONSTRAINT factory_manpower_plans_designation_counts_object_check
      CHECK (jsonb_typeof(designation_counts) = 'object');
  END IF;
END
$$;
