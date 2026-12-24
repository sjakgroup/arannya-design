DO $migration$
BEGIN
  IF to_regclass('public.style_orders') IS NULL
     OR to_regclass('public.factory_allocations') IS NULL
     OR to_regclass('public.purchase_orders') IS NULL
     OR to_regclass('public.production_plans') IS NULL THEN
    RAISE EXCEPTION 'style_orders, factory_allocations, purchase_orders, and production_plans must exist before this migration is run.';
  END IF;

  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;
END
$migration$;

CREATE OR REPLACE FUNCTION public.clear_current_company_style_orders()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $function$
DECLARE
  active_company_id uuid;
  assigned_role text;
  assigned_role_name text;
  assigned_permissions jsonb;
  deleted_count bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to clear Style Orders.';
  END IF;

  active_company_id := public.current_company_id();
  IF active_company_id IS NULL THEN
    RAISE EXCEPTION 'Company information is unavailable. Please sign in again.';
  END IF;

  SELECT profile.role::text
  INTO assigned_role
  FROM public.profiles AS profile
  WHERE profile.id = auth.uid()
    AND profile.company_id::text = active_company_id::text;

  IF assigned_role IS NULL THEN
    RAISE EXCEPTION 'Your profile does not have a role in the active company.';
  END IF;

  SELECT system_role.name, system_role.permissions
  INTO assigned_role_name, assigned_permissions
  FROM public.system_roles AS system_role
  WHERE system_role.company_id = active_company_id
    AND (
      system_role.id::text = assigned_role
      OR lower(system_role.name) = lower(assigned_role)
      OR lower(coalesce(system_role.key, '')) = lower(assigned_role)
    )
  ORDER BY CASE WHEN system_role.id::text = assigned_role THEN 0 ELSE 1 END
  LIMIT 1;

  IF lower(regexp_replace(coalesce(assigned_role_name, ''), '[^a-z0-9]', '', 'g'))
       NOT IN ('admin', 'administrator', 'superadmin', 'superadministrator', 'companyadmin')
     AND NOT (
       coalesce(assigned_permissions, '{}'::jsonb) @> '{"all": true}'::jsonb
       OR coalesce(assigned_permissions, '{}'::jsonb) @> '{"style_orders_delete": true}'::jsonb
       OR coalesce(assigned_permissions, '{}'::jsonb) @> '["all"]'::jsonb
       OR coalesce(assigned_permissions, '{}'::jsonb) @> '["style_orders_delete"]'::jsonb
     ) THEN
    RAISE EXCEPTION 'You do not have permission to clear this company''s Style Orders.';
  END IF;

  DELETE FROM public.production_plans AS plan
  WHERE plan.company_id = active_company_id
    AND (
      plan.factory_allocation_id IN (
        SELECT allocation.id
        FROM public.factory_allocations AS allocation
        WHERE allocation.company_id::text = active_company_id::text
      )
      OR plan.purchase_order_id IN (
        SELECT purchase_order.id
        FROM public.purchase_orders AS purchase_order
        JOIN public.style_orders AS style_order
          ON style_order.id = purchase_order.style_order_id
        WHERE style_order.company_id::text = active_company_id::text
          AND purchase_order.company_id::text = active_company_id::text
      )
    );

  IF to_regclass('public.factory_manpower_plans') IS NOT NULL THEN
    DELETE FROM public.factory_manpower_plans AS manpower_plan
    WHERE manpower_plan.company_id::text = active_company_id::text
      AND manpower_plan.factory_allocation_id IN (
        SELECT allocation.id
        FROM public.factory_allocations AS allocation
        WHERE allocation.company_id::text = active_company_id::text
      );
  END IF;

  DELETE FROM public.factory_allocations AS allocation
  WHERE allocation.company_id::text = active_company_id::text;

  DELETE FROM public.style_orders AS style_order
  WHERE style_order.company_id::text = active_company_id::text;

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.clear_current_company_style_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_current_company_style_orders() TO authenticated;
