DO $migration$
BEGIN
  IF to_regclass('public.style_orders') IS NULL THEN
    RAISE EXCEPTION 'public.style_orders must exist before this migration is run.';
  END IF;

  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  style_order_id uuid NOT NULL REFERENCES public.style_orders(id) ON DELETE CASCADE,
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  field_name varchar(100) NOT NULL,
  old_value text,
  new_value text,
  change_type varchar(20) NOT NULL,
  changed_by uuid REFERENCES auth.users(id),
  change_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.change_history
  ADD COLUMN IF NOT EXISTS company_id uuid;

UPDATE public.change_history AS history
SET company_id = style_order.company_id::uuid
FROM public.style_orders AS style_order
WHERE style_order.id = history.style_order_id
  AND history.company_id IS NULL
  AND style_order.company_id IS NOT NULL;

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM public.change_history WHERE company_id IS NULL) THEN
    RAISE EXCEPTION 'Some change_history rows have no matching company. Assign them to the correct company before rerunning this migration.';
  END IF;
END
$migration$;

ALTER TABLE public.change_history
  ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
  ALTER COLUMN company_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_change_history_company_style_order_created
  ON public.change_history (company_id, style_order_id, created_at DESC);

ALTER TABLE public.change_history ENABLE ROW LEVEL SECURITY;

DO $migration$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'change_history'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.change_history', policy_record.policyname);
  END LOOP;
END
$migration$;

CREATE POLICY change_history_company_select
  ON public.change_history FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

CREATE OR REPLACE FUNCTION public.log_style_order_change_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  changed_field text;
  old_text text;
  new_text text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.change_history (
      style_order_id, company_id, field_name, old_value, new_value, change_type, changed_by
    ) VALUES (
      NEW.id,
      NEW.company_id::uuid,
      'Style Order',
      NULL,
      COALESCE(NEW.style_number, NEW.id::text),
      'created',
      auth.uid()
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    FOR changed_field IN SELECT jsonb_object_keys(to_jsonb(NEW)) LOOP
      IF changed_field IN ('id', 'created_at', 'updated_at', 'company_id', 'style_image', 'style_image_back', 'style_image_side') THEN
        CONTINUE;
      END IF;

      old_text := to_jsonb(OLD) ->> changed_field;
      new_text := to_jsonb(NEW) ->> changed_field;
      IF old_text IS DISTINCT FROM new_text THEN
        INSERT INTO public.change_history (
          style_order_id, company_id, field_name, old_value, new_value, change_type, changed_by
        ) VALUES (
          NEW.id,
          NEW.company_id::uuid,
          changed_field,
          old_text,
          new_text,
          'updated',
          auth.uid()
        );
      END IF;
    END LOOP;
    RETURN NEW;
  END IF;

  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.log_style_order_change_history() FROM PUBLIC;

DROP TRIGGER IF EXISTS style_orders_change_history_trigger ON public.style_orders;
CREATE TRIGGER style_orders_change_history_trigger
  AFTER INSERT OR UPDATE ON public.style_orders
  FOR EACH ROW EXECUTE FUNCTION public.log_style_order_change_history();

ALTER TABLE public.change_history REPLICA IDENTITY FULL;

DO $migration$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'change_history'
     ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.change_history';
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';
