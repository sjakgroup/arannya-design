DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Tenant context is required before migration 085.';
  END IF;

  IF to_regclass('public.daily_production_actuals') IS NULL THEN
    RAISE EXCEPTION 'Run database/migrations/079_daily_production_actuals.sql before migration 085.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.line_wip_line_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  floor_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  report_section text NOT NULL DEFAULT 'LINE'
    CHECK (report_section IN ('LINE', 'PART_RATE')),
  required_machine_count integer NOT NULL DEFAULT 0
    CHECK (required_machine_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT line_wip_line_settings_scope_unique
    UNIQUE (company_id, unit_id, floor_id, line_number)
);

CREATE INDEX IF NOT EXISTS line_wip_line_settings_company_unit_idx
  ON public.line_wip_line_settings (company_id, unit_id);

ALTER TABLE public.line_wip_line_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS line_wip_line_settings_company_isolation
  ON public.line_wip_line_settings;
CREATE POLICY line_wip_line_settings_company_isolation
  ON public.line_wip_line_settings
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.line_wip_line_settings TO authenticated;

ALTER TABLE public.daily_production_actuals
  ADD COLUMN IF NOT EXISTS aqc_machine_count integer NOT NULL DEFAULT 0
    CHECK (aqc_machine_count >= 0),
  ADD COLUMN IF NOT EXISTS supporter_count integer NOT NULL DEFAULT 0
    CHECK (supporter_count >= 0),
  ADD COLUMN IF NOT EXISTS completed_hours_override integer
    CHECK (completed_hours_override BETWEEN 0 AND 12),
  ADD COLUMN IF NOT EXISTS remark text;
