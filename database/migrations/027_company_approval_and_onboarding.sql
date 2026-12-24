-- Company onboarding + master-admin approval enforcement
-- This migration must be applied in the Supabase SQL Editor.

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved';

-- Preserve access for companies that already existed when onboarding approval
-- is introduced. New companies are explicitly created as pending below.
ALTER TABLE public.companies
  ALTER COLUMN approval_status SET DEFAULT 'pending';

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS approved_by UUID NULL REFERENCES auth.users(id);

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'companies_approval_status_check'
  ) THEN
    ALTER TABLE public.companies
      ADD CONSTRAINT companies_approval_status_check
      CHECK (approval_status IN ('pending','approved','rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS companies_approval_status_idx
  ON public.companies (approval_status, created_at);

-- Recreate the company creation procedure so every new company starts pending.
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
AS $$
DECLARE
  new_company_id UUID;
  new_user_id UUID;
  result JSONB;
BEGIN
  INSERT INTO public.companies (
    name,
    industry,
    email,
    phone,
    address,
    city,
    state,
    pincode,
    gst_number,
    approval_status,
    created_by
  ) VALUES (
    company_name,
    industry,
    company_email,
    company_phone,
    company_address,
    city,
    state,
    pincode,
    gst_number,
    'pending',
    admin_id
  )
  RETURNING id INTO new_company_id;

  INSERT INTO public.users (
    auth_user_id,
    email,
    first_name,
    last_name,
    phone,
    company_id,
    role,
    is_active,
    created_by
  ) VALUES (
    admin_id,
    admin_email,
    admin_first_name,
    admin_last_name,
    admin_phone,
    new_company_id,
    'admin',
    true,
    admin_id
  )
  RETURNING id INTO new_user_id;

  result := jsonb_build_object(
    'success', true,
    'company_id', new_company_id,
    'user_id', new_user_id,
    'approval_status', 'pending'
  );

  RETURN result;
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'Error creating company and admin: %', SQLERRM;
END;
$$;

-- Supervisor / Master Admin approval function.
CREATE OR REPLACE FUNCTION public.approve_company(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF lower(COALESCE(current_setting('request.jwt.claims', true), '')) = '' THEN
    RAISE EXCEPTION 'Only authenticated users may approve a company.';
  END IF;

  IF lower(COALESCE((auth.jwt() ->> 'email'), '')) <> 'missionsjak2022@gmail.com' THEN
    RAISE EXCEPTION 'Only the Supervisor / Master Admin may approve a company.';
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

-- Fast login gate for any app layer that checks company approval before redirect.
CREATE OR REPLACE FUNCTION public.company_is_approved(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.companies c
    WHERE c.id = p_company_id
      AND c.approval_status = 'approved'
  );
$$;

-- Standard reusable pattern for ALL future tables in this multi-tenant SaaS.
-- 1) Add company_id UUID NOT NULL references public.companies(id)
-- 2) Add unit_id UUID NULL when the table is unit/factory scoped
-- 3) Turn on RLS and add a policy matching the active company
-- 4) Block any pending company from writing or reading this table

-- Example template for future tables:
-- CREATE TABLE public.example_table (
--   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--   company_id UUID NOT NULL REFERENCES public.companies(id),
--   unit_id UUID NULL,
--   name TEXT,
--   created_at TIMESTAMPTZ DEFAULT NOW()
-- );
--
-- ALTER TABLE public.example_table ENABLE ROW LEVEL SECURITY;
--
-- CREATE POLICY "example_select_company_only"
-- ON public.example_table
-- FOR SELECT
-- USING (
--   company_id = ((auth.jwt() -> 'user_metadata' ->> 'company_id')::uuid)
--   AND EXISTS (
--     SELECT 1 FROM public.companies c
--     WHERE c.id = example_table.company_id
--       AND c.approval_status = 'approved'
--   )
-- );
--
-- CREATE POLICY "example_modify_company_only"
-- ON public.example_table
-- FOR INSERT WITH CHECK (
--   company_id = ((auth.jwt() -> 'user_metadata' ->> 'company_id')::uuid)
--   AND EXISTS (
--     SELECT 1 FROM public.companies c
--     WHERE c.id = example_table.company_id
--       AND c.approval_status = 'approved'
--   )
-- );
--
-- CREATE POLICY "example_update_company_only"
-- ON public.example_table
-- FOR UPDATE
-- USING (
--   company_id = ((auth.jwt() -> 'user_metadata' ->> 'company_id')::uuid)
--   AND EXISTS (
--     SELECT 1 FROM public.companies c
--     WHERE c.id = example_table.company_id
--       AND c.approval_status = 'approved'
--   )
-- )
-- WITH CHECK (
--   company_id = ((auth.jwt() -> 'user_metadata' ->> 'company_id')::uuid)
--   AND EXISTS (
--     SELECT 1 FROM public.companies c
--     WHERE c.id = example_table.company_id
--       AND c.approval_status = 'approved'
--   )
-- );
--
-- CREATE INDEX IF NOT EXISTS example_table_company_idx
--   ON public.example_table (company_id, unit_id);
