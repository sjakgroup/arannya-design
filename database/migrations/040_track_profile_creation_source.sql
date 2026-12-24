ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS creation_source TEXT NOT NULL DEFAULT 'legacy_unverified';

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_creation_source_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_creation_source_check
      CHECK (creation_source IN (
        'company_registration',
        'company_admin',
        'legacy_unverified'
      ));
  END IF;
END
$migration$;

UPDATE public.profiles AS profile
SET creation_source = 'company_registration',
    created_by = NULL
FROM public.companies AS company
WHERE company.id = profile.company_id
  AND company.created_by = profile.id;

CREATE INDEX IF NOT EXISTS idx_profiles_company_created_by
  ON public.profiles (company_id, created_by);

INSERT INTO public.system_roles (
  name, description, type, permissions, company_id, key
)
SELECT DISTINCT
  'Admin',
  'Company administrator with full access to this company''s ERP data.',
  'system',
  '{"all": true}'::jsonb,
  profile.company_id,
  profile.company_id::text || ':admin'
FROM public.profiles AS profile
WHERE profile.company_id IS NOT NULL
  AND lower(btrim(profile.role::text)) = 'admin'
ON CONFLICT (company_id, name) DO NOTHING;

CREATE OR REPLACE FUNCTION public.guard_profile_creation_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.role() = 'authenticated' THEN
      NEW.created_by := auth.uid();
      NEW.creation_source := 'company_admin';
    END IF;
    RETURN NEW;
  END IF;

  IF auth.role() = 'authenticated'
     AND (
       NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.creation_source IS DISTINCT FROM OLD.creation_source
     ) THEN
    RAISE EXCEPTION 'Profile creation audit fields cannot be changed directly.';
  END IF;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.guard_profile_creation_audit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guard_profile_creation_audit() TO authenticated;

DROP TRIGGER IF EXISTS guard_profile_creation_audit ON public.profiles;
CREATE TRIGGER guard_profile_creation_audit
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_creation_audit();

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
AS $function$
DECLARE
  registered_email TEXT;
  existing_company_id UUID;
  new_company_id UUID;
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
    name, code, industry, email, phone, address, city, state, pincode,
    gst_number, approval_status, created_by
  ) VALUES (
    company_name, 'CMP-' || upper(replace(gen_random_uuid()::text, '-', '')),
    industry, company_email, company_phone,
    (jsonb_populate_record(
      NULL::public.companies,
      jsonb_build_object('address', company_address)
    )).address,
    city, state, pincode, gst_number, 'pending', admin_id
  )
  RETURNING id INTO new_company_id;

  INSERT INTO public.system_roles (
    name, description, type, permissions, company_id, key
  ) VALUES (
    'Admin',
    'Company administrator with full access to this company''s ERP data.',
    'system',
    '{"all": true}'::jsonb,
    new_company_id,
    new_company_id::text || ':admin'
  )
  ON CONFLICT (company_id, name) DO UPDATE
    SET description = EXCLUDED.description,
        type = EXCLUDED.type,
        permissions = EXCLUDED.permissions,
        key = EXCLUDED.key;

  INSERT INTO public.profiles (
    id, email, full_name, phone, role, company_id, is_active,
    created_by, creation_source
  ) VALUES (
    admin_id, admin_email,
    CONCAT_WS(' ', admin_first_name, admin_last_name),
    admin_phone, 'admin', new_company_id, true,
    NULL, 'company_registration'
  )
  ON CONFLICT (id) DO UPDATE
    SET company_id = EXCLUDED.company_id,
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone,
        role = EXCLUDED.role,
        is_active = true,
        created_by = NULL,
        creation_source = 'company_registration';

  RETURN jsonb_build_object(
    'success', true,
    'company_id', new_company_id,
    'user_id', admin_id,
    'approval_status', 'pending'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_company_with_admin(
  TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_company_with_admin(
  TEXT, TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO service_role;
