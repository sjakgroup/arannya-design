DO $$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    EXECUTE $function$
      CREATE FUNCTION public.current_company_id()
      RETURNS uuid
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS 'SELECT company_id FROM public.profiles WHERE id = auth.uid()'
    $function$;
    EXECUTE 'REVOKE ALL ON FUNCTION public.current_company_id() FROM PUBLIC';
  END IF;
END
$$;

GRANT EXECUTE ON FUNCTION public.current_company_id() TO authenticated;

CREATE TABLE IF NOT EXISTS public.units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid GENERATED ALWAYS AS (id) STORED,
  company_id uuid NOT NULL DEFAULT current_company_id(),
  factory_capacity_master_id uuid,
  line_start integer NOT NULL DEFAULT 1 CHECK (line_start > 0),
  unit_code text,
  name text NOT NULL,
  lines integer NOT NULL CHECK (lines > 0),
  machines integer NOT NULL CHECK (machines > 0),
  supervisor_name text,
  floor_incharge_name text,
  daily_stitching_capacity integer NOT NULL DEFAULT 0 CHECK (daily_stitching_capacity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.units
  ADD COLUMN IF NOT EXISTS factory_capacity_master_id uuid,
  ADD COLUMN IF NOT EXISTS line_start integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unit_code text,
  ADD COLUMN IF NOT EXISTS supervisor_name text,
  ADD COLUMN IF NOT EXISTS floor_incharge_name text,
  ADD COLUMN IF NOT EXISTS daily_stitching_capacity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS unit_id uuid GENERATED ALWAYS AS (id) STORED;

ALTER TABLE public.units
  ALTER COLUMN company_id SET DEFAULT current_company_id(),
  ALTER COLUMN company_id SET NOT NULL;

DROP INDEX IF EXISTS public.units_company_unit_code_uidx;

CREATE INDEX IF NOT EXISTS units_company_unit_id_idx
  ON public.units (company_id, unit_id);

CREATE TABLE IF NOT EXISTS public.factory_capacity_master (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid GENERATED ALWAYS AS (id) STORED,
  company_id uuid NOT NULL DEFAULT current_company_id(),
  unit_code text NOT NULL,
  unit_name text NOT NULL,
  lines integer NOT NULL CHECK (lines > 0),
  machines integer NOT NULL CHECK (machines > 0),
  hours_per_day integer NOT NULL CHECK (hours_per_day BETWEEN 1 AND 24),
  days_per_month integer NOT NULL CHECK (days_per_month BETWEEN 1 AND 31),
  avg_efficiency numeric NOT NULL CHECK (avg_efficiency BETWEEN 0 AND 100),
  daily_stitching_capacity integer NOT NULL CHECK (daily_stitching_capacity >= 0),
  daily_finishing_capacity integer NOT NULL CHECK (daily_finishing_capacity >= 0),
  daily_peak integer NOT NULL DEFAULT 0,
  monthly_peak integer NOT NULL DEFAULT 0,
  daily_actual_sam integer NOT NULL DEFAULT 0,
  monthly_actual_sam integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS factory_capacity_master_company_id_uidx
  ON public.factory_capacity_master (company_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS factory_capacity_master_company_code_uidx
  ON public.factory_capacity_master (company_id, unit_code);

CREATE INDEX IF NOT EXISTS factory_capacity_master_company_unit_idx
  ON public.factory_capacity_master (company_id, unit_id);

CREATE INDEX IF NOT EXISTS units_company_unit_code_idx
  ON public.units (company_id, unit_code);

ALTER TABLE public.factory_capacity_master ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS factory_capacity_master_company_isolation ON public.factory_capacity_master;
CREATE POLICY factory_capacity_master_company_isolation
  ON public.factory_capacity_master
  FOR ALL
  USING (company_id = current_company_id())
  WITH CHECK (company_id = current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.factory_capacity_master TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'units_factory_capacity_master_company_fk'
      AND conrelid = 'public.units'::regclass
  ) THEN
    ALTER TABLE public.units
      ADD CONSTRAINT units_factory_capacity_master_company_fk
      FOREIGN KEY (company_id, factory_capacity_master_id)
      REFERENCES public.factory_capacity_master (company_id, id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

UPDATE public.units AS mapped_unit
SET unit_code = master_unit.unit_code
FROM public.factory_capacity_master AS master_unit
WHERE mapped_unit.company_id = master_unit.company_id
  AND mapped_unit.factory_capacity_master_id = master_unit.id
  AND mapped_unit.unit_code IS DISTINCT FROM master_unit.unit_code;

DROP TRIGGER IF EXISTS validate_factory_floor_mapping ON public.units;

WITH numbered_floors AS (
  SELECT
    id,
    COALESCE(
      SUM(lines) OVER (
        PARTITION BY company_id, factory_capacity_master_id
        ORDER BY created_at, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
      ),
      0
    ) + 1 AS assigned_line_start
  FROM public.units
  WHERE factory_capacity_master_id IS NOT NULL
)
UPDATE public.units AS floor_unit
SET line_start = numbered_floors.assigned_line_start
FROM numbered_floors
WHERE floor_unit.id = numbered_floors.id
  AND floor_unit.line_start IS DISTINCT FROM numbered_floors.assigned_line_start;

CREATE INDEX IF NOT EXISTS units_company_factory_floor_lines_idx
  ON public.units (company_id, factory_capacity_master_id, line_start);

DROP INDEX IF EXISTS public.units_company_factory_floor_name_idx;

CREATE OR REPLACE FUNCTION public.validate_factory_floor_mapping()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  factory_line_capacity integer;
BEGIN
  IF NEW.factory_capacity_master_id IS NULL THEN
    RAISE EXCEPTION 'Select a Factory Capacity Master unit for this floor.';
  END IF;

  SELECT lines
  INTO factory_line_capacity
  FROM public.factory_capacity_master
  WHERE id = NEW.factory_capacity_master_id
    AND company_id = NEW.company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The selected Factory Capacity Master unit does not belong to this company.';
  END IF;

  IF NEW.line_start < 1 OR NEW.line_start + NEW.lines - 1 > factory_line_capacity THEN
    RAISE EXCEPTION 'This floor line range exceeds the selected factory''s configured total of % lines.', factory_line_capacity;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.units AS existing
    WHERE existing.company_id = NEW.company_id
      AND existing.factory_capacity_master_id = NEW.factory_capacity_master_id
      AND existing.id <> NEW.id
      AND existing.line_start < NEW.line_start + NEW.lines
      AND existing.line_start + existing.lines > NEW.line_start
  ) THEN
    RAISE EXCEPTION 'These line numbers are already assigned to another floor in this factory.';
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS validate_factory_floor_mapping ON public.units;
CREATE TRIGGER validate_factory_floor_mapping
  BEFORE INSERT OR UPDATE
  ON public.units
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_factory_floor_mapping();

CREATE OR REPLACE FUNCTION public.validate_factory_line_capacity_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.units AS floor_unit
    WHERE floor_unit.company_id = NEW.company_id
      AND floor_unit.factory_capacity_master_id = NEW.id
      AND floor_unit.line_start + floor_unit.lines - 1 > NEW.lines
  ) THEN
    RAISE EXCEPTION 'Factory line capacity cannot be reduced below the line ranges already assigned to its floors.';
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS validate_factory_line_capacity_change ON public.factory_capacity_master;
CREATE TRIGGER validate_factory_line_capacity_change
  BEFORE UPDATE OF lines
  ON public.factory_capacity_master
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_factory_line_capacity_change();

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS units_company_isolation ON public.units;
CREATE POLICY units_company_isolation
  ON public.units
  FOR ALL
  USING (company_id = current_company_id())
  WITH CHECK (company_id = current_company_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.units TO authenticated;

NOTIFY pgrst, 'reload schema';
