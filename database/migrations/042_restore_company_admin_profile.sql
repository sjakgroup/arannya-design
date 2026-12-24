DO $restore_profile$
DECLARE
  target_email TEXT := 'costapps123@gmail.com';
  target_user_id UUID;
  target_company_id UUID;
  linked_company_count INTEGER;
  first_name TEXT;
  last_name TEXT;
  phone_number TEXT;
  restored_full_name TEXT;
BEGIN
  SELECT
    id,
    raw_user_meta_data ->> 'first_name',
    raw_user_meta_data ->> 'last_name',
    raw_user_meta_data ->> 'phone'
  INTO target_user_id, first_name, last_name, phone_number
  FROM auth.users
  WHERE LOWER(email) = LOWER(target_email);

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'No Supabase Auth user exists for the supplied email; profile recovery stopped.';
  END IF;

  SELECT COUNT(*)
  INTO linked_company_count
  FROM public.companies
  WHERE created_by = target_user_id;

  IF linked_company_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one company created by this Auth user; found %. Profile recovery stopped.', linked_company_count;
  END IF;

  SELECT id
  INTO target_company_id
  FROM public.companies
  WHERE created_by = target_user_id;

  IF EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = target_user_id
      AND company_id IS DISTINCT FROM target_company_id
  ) THEN
    RAISE EXCEPTION 'An existing profile is linked to a different company; profile recovery stopped.';
  END IF;

  restored_full_name := COALESCE(
    NULLIF(CONCAT_WS(' ', NULLIF(first_name, ''), NULLIF(last_name, '')), ''),
    target_email
  );

  INSERT INTO public.system_roles (
    name, description, permissions, company_id, key
  ) VALUES (
    'Admin',
    'Company administrator with full access to this company''s ERP data.',
    '{"all": true}'::jsonb,
    target_company_id,
    target_company_id::TEXT || ':admin'
  )
  ON CONFLICT (company_id, name) DO NOTHING;

  INSERT INTO public.profiles (
    id, email, full_name, phone, role, company_id, is_active
  ) VALUES (
    target_user_id, target_email, restored_full_name, phone_number,
    'admin', target_company_id, true
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone,
        role = EXCLUDED.role,
        company_id = EXCLUDED.company_id,
        is_active = true;
END;
$restore_profile$;
