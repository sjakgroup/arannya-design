DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.marketing_capacity_targets') IS NULL THEN
    RAISE EXCEPTION 'Run migration 025 and define public.current_company_id() before migration 026.';
  END IF;
END
$migration$;

ALTER TABLE public.marketing_capacity_targets
  ADD COLUMN IF NOT EXISTS last_change_reason text;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'marketing_capacity_targets_reason_length_check'
      AND conrelid = 'public.marketing_capacity_targets'::regclass
  ) THEN
    ALTER TABLE public.marketing_capacity_targets
      ADD CONSTRAINT marketing_capacity_targets_reason_length_check
      CHECK (last_change_reason IS NULL OR length(last_change_reason) <= 500);
  END IF;
END
$constraints$;

CREATE TABLE IF NOT EXISTS public.marketing_capacity_target_baselines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  department_id uuid,
  target_month date NOT NULL CHECK (extract(day FROM target_month) = 1),
  baseline_quantity integer NOT NULL CHECK (baseline_quantity >= 0),
  baseline_at timestamptz NOT NULL DEFAULT now(),
  baseline_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id, department_id)
    REFERENCES public.customer_departments (company_id, customer_id, id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS marketing_capacity_target_baselines_customer_month_uidx
  ON public.marketing_capacity_target_baselines (company_id, unit_id, customer_id, target_month)
  WHERE department_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS marketing_capacity_target_baselines_department_month_uidx
  ON public.marketing_capacity_target_baselines (company_id, unit_id, customer_id, department_id, target_month)
  WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS marketing_capacity_target_baselines_company_unit_idx
  ON public.marketing_capacity_target_baselines (company_id, unit_id);

CREATE TABLE IF NOT EXISTS public.marketing_capacity_target_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid NOT NULL,
  target_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  department_id uuid,
  target_month date NOT NULL CHECK (extract(day FROM target_month) = 1),
  previous_quantity integer NOT NULL CHECK (previous_quantity >= 0),
  new_quantity integer NOT NULL CHECK (new_quantity >= 0),
  change_reason text NOT NULL CHECK (length(change_reason) BETWEEN 1 AND 500),
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by uuid,
  FOREIGN KEY (company_id, unit_id)
    REFERENCES public.factory_capacity_master (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, customer_id, department_id)
    REFERENCES public.customer_departments (company_id, customer_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS marketing_capacity_target_changes_company_unit_idx
  ON public.marketing_capacity_target_changes (company_id, unit_id);

CREATE INDEX IF NOT EXISTS marketing_capacity_target_changes_company_month_idx
  ON public.marketing_capacity_target_changes (company_id, unit_id, target_month, changed_at DESC);

ALTER TABLE public.marketing_capacity_target_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_capacity_target_changes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_capacity_target_baselines_company_isolation
  ON public.marketing_capacity_target_baselines;
CREATE POLICY marketing_capacity_target_baselines_company_isolation
  ON public.marketing_capacity_target_baselines
  FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS marketing_capacity_target_changes_company_isolation
  ON public.marketing_capacity_target_changes;
CREATE POLICY marketing_capacity_target_changes_company_isolation
  ON public.marketing_capacity_target_changes
  FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

GRANT SELECT ON public.marketing_capacity_target_baselines TO authenticated;
GRANT SELECT ON public.marketing_capacity_target_changes TO authenticated;

INSERT INTO public.marketing_capacity_target_baselines (
  company_id, unit_id, customer_id, department_id, target_month,
  baseline_quantity, baseline_at, baseline_by
)
SELECT
  target.company_id, target.unit_id, target.customer_id, target.department_id, target.target_month,
  target.offered_quantity, now(), NULL
FROM public.marketing_capacity_targets AS target
WHERE target.department_id IS NULL
ON CONFLICT (company_id, unit_id, customer_id, target_month)
  WHERE department_id IS NULL DO NOTHING;

INSERT INTO public.marketing_capacity_target_baselines (
  company_id, unit_id, customer_id, department_id, target_month,
  baseline_quantity, baseline_at, baseline_by
)
SELECT
  target.company_id, target.unit_id, target.customer_id, target.department_id, target.target_month,
  target.offered_quantity, now(), NULL
FROM public.marketing_capacity_targets AS target
WHERE target.department_id IS NOT NULL
ON CONFLICT (company_id, unit_id, customer_id, department_id, target_month)
  WHERE department_id IS NOT NULL DO NOTHING;

CREATE OR REPLACE FUNCTION public.track_marketing_capacity_target_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  reason text;
BEGIN
  IF NEW.company_id <> public.current_company_id() THEN
    RAISE EXCEPTION 'Capacity target company does not match the active tenant.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.department_id IS NULL THEN
      INSERT INTO public.marketing_capacity_target_baselines (
        company_id, unit_id, customer_id, department_id, target_month,
        baseline_quantity, baseline_at, baseline_by
      ) VALUES (
        NEW.company_id, NEW.unit_id, NEW.customer_id, NULL, NEW.target_month,
        NEW.offered_quantity, now(), auth.uid()
      )
      ON CONFLICT (company_id, unit_id, customer_id, target_month)
        WHERE department_id IS NULL DO NOTHING;
    ELSE
      INSERT INTO public.marketing_capacity_target_baselines (
        company_id, unit_id, customer_id, department_id, target_month,
        baseline_quantity, baseline_at, baseline_by
      ) VALUES (
        NEW.company_id, NEW.unit_id, NEW.customer_id, NEW.department_id, NEW.target_month,
        NEW.offered_quantity, now(), auth.uid()
      )
      ON CONFLICT (company_id, unit_id, customer_id, department_id, target_month)
        WHERE department_id IS NOT NULL DO NOTHING;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.unit_id IS DISTINCT FROM OLD.unit_id
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.department_id IS DISTINCT FROM OLD.department_id
     OR NEW.target_month IS DISTINCT FROM OLD.target_month THEN
    RAISE EXCEPTION 'Capacity target identity cannot be changed after creation.';
  END IF;

  IF NEW.offered_quantity IS DISTINCT FROM OLD.offered_quantity THEN
    reason := NULLIF(BTRIM(NEW.last_change_reason), '');
    IF reason IS NULL THEN
      RAISE EXCEPTION 'Enter a reason for changing offered capacity.';
    END IF;
    INSERT INTO public.marketing_capacity_target_changes (
      company_id, unit_id, target_id, customer_id, department_id, target_month,
      previous_quantity, new_quantity, change_reason, changed_at, changed_by
    ) VALUES (
      NEW.company_id, NEW.unit_id, NEW.id, NEW.customer_id, NEW.department_id, NEW.target_month,
      OLD.offered_quantity, NEW.offered_quantity, reason, now(), auth.uid()
    );
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS marketing_capacity_target_audit
  ON public.marketing_capacity_targets;
CREATE TRIGGER marketing_capacity_target_audit
  AFTER INSERT OR UPDATE ON public.marketing_capacity_targets
  FOR EACH ROW
  EXECUTE FUNCTION public.track_marketing_capacity_target_change();

NOTIFY pgrst, 'reload schema';
