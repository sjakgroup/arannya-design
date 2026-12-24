-- Secure public onboarding and Supervisor approval.
-- Run after migrations 027 and 029 in the Supabase SQL Editor.

ALTER TABLE public.companies
  ALTER COLUMN approval_status SET DEFAULT 'pending';

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_company_is_approved()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    JOIN public.companies AS company ON company.id = profile.company_id
    WHERE profile.id = auth.uid()
      AND company.approval_status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.current_company_is_approved() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_company_is_approved() TO authenticated;

DO $$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Tenant isolation requires public.current_company_id(); install the tenant-context migration first.';
  END IF;
END;
$$;

-- This restrictive policy is ANDed with existing policies, so legacy broad
-- policies cannot grant authenticated users cross-company or pending access.
DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOR table_name IN
    SELECT DISTINCT relation.relname
    FROM pg_class AS relation
    JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
    JOIN pg_attribute AS column_info ON column_info.attrelid = relation.oid
    WHERE namespace.nspname = 'public'
      AND relation.relkind IN ('r', 'p')
      AND column_info.attname = 'company_id'
      AND column_info.attnum > 0
      AND NOT column_info.attisdropped
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS company_approval_gate ON public.%I', table_name);
    EXECUTE format(
      'CREATE POLICY company_approval_gate ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (company_id::text = (SELECT public.current_company_id())::text AND (SELECT public.current_company_is_approved())) WITH CHECK (company_id::text = (SELECT public.current_company_id())::text AND (SELECT public.current_company_is_approved()))',
      table_name
    );
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS company_tenant_boundary ON public.companies;
CREATE POLICY company_tenant_boundary
ON public.companies AS RESTRICTIVE
FOR ALL TO authenticated
USING (
  LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'missionsjak2022@gmail.com'
  OR id = (SELECT public.current_company_id())
)
WITH CHECK (
  LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'missionsjak2022@gmail.com'
  OR id = (SELECT public.current_company_id())
);

DROP POLICY IF EXISTS company_members_view_their_company ON public.companies;
CREATE POLICY company_members_view_their_company
ON public.companies
FOR SELECT TO authenticated
USING (
  id = (SELECT public.current_company_id())
  OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'missionsjak2022@gmail.com'
);

CREATE OR REPLACE FUNCTION public.create_company_with_admin(
  admin_email TEXT,
  admin_first_name TEXT,
  admin_last_name TEXT,
  admin_phone TEXT,
  admin_id UUID,
  company_name TEXT,
  industry TEXT,
  company_email TEXT,
  company_phone TEXT,
  company_address TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  gst_number TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  registered_email TEXT;
  existing_company_id UUID;
  new_company_id UUID;
  new_user_id UUID;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Company registration must use the trusted registration service.';
  END IF;

  SELECT email INTO registered_email
  FROM auth.users
  WHERE id = admin_id;

  IF registered_email IS NULL OR LOWER(registered_email) <> LOWER(admin_email) THEN
    RAISE EXCEPTION 'Registration email does not match the authentication account.';
  END IF;

  SELECT company_id INTO existing_company_id
  FROM public.profiles
  WHERE id = admin_id
  FOR UPDATE;

  IF existing_company_id IS NOT NULL THEN
    RAISE EXCEPTION 'This account is already linked to a company.';
  END IF;

  INSERT INTO public.companies (
    name, industry, email, phone, address, city, state, pincode,
    gst_number, approval_status, created_by
  ) VALUES (
    company_name, industry, company_email, company_phone, company_address,
    city, state, pincode, gst_number, 'pending', admin_id
  )
  RETURNING id INTO new_company_id;

  UPDATE public.users
  SET email = admin_email,
      first_name = admin_first_name,
      last_name = admin_last_name,
      phone = admin_phone,
      company_id = new_company_id,
      role = 'admin',
      is_active = true
  WHERE auth_user_id = admin_id
  RETURNING id INTO new_user_id;

  IF new_user_id IS NULL THEN
    INSERT INTO public.users (
      auth_user_id, email, first_name, last_name, phone, company_id,
      role, is_active, created_by
    ) VALUES (
      admin_id, admin_email, admin_first_name, admin_last_name, admin_phone,
      new_company_id, 'admin', true, admin_id
    )
    RETURNING id INTO new_user_id;
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, phone, role, company_id, is_active
  ) VALUES (
    admin_id, admin_email,
    CONCAT_WS(' ', admin_first_name, admin_last_name),
    admin_phone, 'admin', new_company_id, true
  )
  ON CONFLICT (id) DO UPDATE
    SET company_id = EXCLUDED.company_id,
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone,
        role = EXCLUDED.role,
        is_active = true;

  RETURN jsonb_build_object(
    'success', true,
    'company_id', new_company_id,
    'user_id', new_user_id,
    'approval_status', 'pending'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_company_with_admin(
  TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_company_with_admin(
  TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_company_approval_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.approval_status := 'pending';
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    IF OLD.approval_status <> 'pending'
       OR NEW.approval_status <> 'approved'
       OR auth.uid() IS NULL
       OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) <> 'missionsjak2022@gmail.com' THEN
      RAISE EXCEPTION 'Only the configured Supervisor may approve a pending company.';
    END IF;

    NEW.approved_by := auth.uid();
    NEW.approved_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_company_approval_changes ON public.companies;
CREATE TRIGGER enforce_company_approval_changes
BEFORE INSERT OR UPDATE OF approval_status ON public.companies
FOR EACH ROW
EXECUTE FUNCTION public.enforce_company_approval_changes();

CREATE OR REPLACE FUNCTION public.approve_company(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) <> 'missionsjak2022@gmail.com' THEN
    RAISE EXCEPTION 'Only the configured Supervisor may approve companies.';
  END IF;

  UPDATE public.companies
  SET approval_status = 'approved',
      approved_by = auth.uid(),
      approved_at = NOW(),
      updated_at = NOW()
  WHERE id = p_company_id
    AND approval_status = 'pending';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_company(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_company(UUID) TO authenticated;

DROP POLICY IF EXISTS "Supervisor can view company approvals" ON public.companies;
CREATE POLICY "Supervisor can view company approvals"
ON public.companies
FOR SELECT
TO authenticated
USING (
  LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'missionsjak2022@gmail.com'
);
