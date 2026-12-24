DO $migration$
BEGIN
  IF to_regclass('public.style_orders') IS NULL THEN
    RAISE EXCEPTION 'Run the style orders migration before migration 083.';
  END IF;
END
$migration$;

ALTER TABLE public.style_orders
  ADD COLUMN IF NOT EXISTS order_confirmed_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_style_order_confirmed_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.order_stage = 'confirmed' THEN
    IF TG_OP = 'INSERT' OR OLD.order_stage IS DISTINCT FROM NEW.order_stage THEN
      NEW.order_confirmed_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS style_orders_confirmation_timestamp
  ON public.style_orders;

CREATE TRIGGER style_orders_confirmation_timestamp
  BEFORE INSERT OR UPDATE OF order_stage
  ON public.style_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_style_order_confirmed_at();

NOTIFY pgrst, 'reload schema';
