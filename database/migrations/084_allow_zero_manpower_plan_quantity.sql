ALTER TABLE public.factory_manpower_plans
  DROP CONSTRAINT IF EXISTS factory_manpower_plans_planned_quantity_positive_check;

ALTER TABLE public.factory_manpower_plans
  ADD CONSTRAINT factory_manpower_plans_planned_quantity_positive_check
  CHECK (planned_quantity IS NULL OR planned_quantity >= 0);
