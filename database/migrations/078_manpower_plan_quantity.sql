ALTER TABLE public.factory_manpower_plans
  ADD COLUMN IF NOT EXISTS planned_quantity integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'factory_manpower_plans_planned_quantity_positive_check'
      AND conrelid = 'public.factory_manpower_plans'::regclass
  ) THEN
    ALTER TABLE public.factory_manpower_plans
      ADD CONSTRAINT factory_manpower_plans_planned_quantity_positive_check
      CHECK (planned_quantity IS NULL OR planned_quantity > 0);
  END IF;
END
$$;
