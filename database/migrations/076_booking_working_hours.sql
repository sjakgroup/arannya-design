ALTER TABLE public.factory_allocations
  ADD COLUMN IF NOT EXISTS working_hours_per_day smallint NOT NULL DEFAULT 8
  CHECK (working_hours_per_day BETWEEN 1 AND 24);

ALTER TABLE public.production_plans
  ADD COLUMN IF NOT EXISTS working_hours_per_day smallint NOT NULL DEFAULT 8
  CHECK (working_hours_per_day BETWEEN 1 AND 24);
