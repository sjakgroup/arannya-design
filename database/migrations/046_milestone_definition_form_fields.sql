DO $migration$
BEGIN
  IF to_regclass('public.milestone_definitions') IS NULL
     OR to_regclass('public.departments') IS NULL THEN
    RAISE EXCEPTION 'Run migrations 045 and the departments master migration before migration 046.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'departments'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'public.departments.company_id is required for milestone department selection.';
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS departments_company_id_id_uidx
  ON public.departments (company_id, id);

ALTER TABLE public.milestone_definitions
  ADD COLUMN IF NOT EXISTS linked_style_date text NOT NULL DEFAULT 'None',
  ADD COLUMN IF NOT EXISTS responsible_department_id uuid,
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assigned_person_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS date_calculation_reference text NOT NULL DEFAULT '';

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.milestone_definitions'::regclass
      AND conname = 'milestone_definitions_linked_style_date_check'
  ) THEN
    ALTER TABLE public.milestone_definitions
      ADD CONSTRAINT milestone_definitions_linked_style_date_check
      CHECK (linked_style_date IN ('None', 'Est. PCD Date', 'Ex-Factory Date', 'FOB Date'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.milestone_definitions'::regclass
      AND conname = 'milestone_definitions_date_calculation_reference_check'
  ) THEN
    ALTER TABLE public.milestone_definitions
      ADD CONSTRAINT milestone_definitions_date_calculation_reference_check
      CHECK (date_calculation_reference IN ('', 'Order Confirmation Date', 'PCD Date', 'FOB Date'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.milestone_definitions'::regclass
      AND conname = 'milestone_definitions_company_responsible_department_fk'
  ) THEN
    ALTER TABLE public.milestone_definitions
      ADD CONSTRAINT milestone_definitions_company_responsible_department_fk
      FOREIGN KEY (company_id, responsible_department_id)
      REFERENCES public.departments (company_id, id)
      ON DELETE RESTRICT;
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS milestone_definitions_company_responsible_department_idx
  ON public.milestone_definitions (company_id, responsible_department_id);

NOTIFY pgrst, 'reload schema';
