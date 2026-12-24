-- Company registration uses profiles as the application-user record.
-- Do not depend on the legacy public.users table, which is absent in this schema.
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
