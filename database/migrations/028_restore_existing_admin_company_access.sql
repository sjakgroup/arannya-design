-- Restore the pre-existing company's access after approval_status was added
-- with a pending default. This is intentionally scoped to the specified login.
DO $$
DECLARE
  affected_rows INTEGER;
BEGIN
  UPDATE public.companies AS company
  SET approval_status = 'approved',
      approved_at = COALESCE(company.approved_at, NOW()),
      updated_at = NOW()
  FROM public.profiles AS profile
  JOIN auth.users AS auth_user ON auth_user.id = profile.id
  WHERE company.id = profile.company_id
    AND LOWER(auth_user.email) = LOWER('PROD.POOJAINTL@Gmail.com');

  GET DIAGNOSTICS affected_rows = ROW_COUNT;
  IF affected_rows = 0 THEN
    RAISE EXCEPTION 'No company was linked to the specified existing admin account.';
  END IF;
END;
$$;
