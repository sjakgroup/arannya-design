-- Fix for missing user profile
-- This script creates a user profile in public.users for the existing auth user

DO $$
DECLARE
  v_user_id UUID := '8cfea42d-d646-417d-a387-3e87d72bee03';
  v_email TEXT := 'missionsjak2022@gmail.com';
  v_company_id UUID;
  v_profile_exists BOOLEAN;
  v_company_exists BOOLEAN;
  v_username TEXT;
  v_first_name TEXT;
  v_last_name TEXT;
  
BEGIN
  -- Check if user already has a profile
  SELECT EXISTS(SELECT 1 FROM public.users WHERE auth_user_id = v_user_id) INTO v_profile_exists;
  
  IF NOT v_profile_exists THEN
    RAISE NOTICE 'Creating profile for user % (ID: %)', v_email, v_user_id;
    
    -- Extract first and last name from email
    v_username := split_part(v_email, '@', 1);
    v_first_name := INITCAP(COALESCE(NULLIF(SPLIT_PART(v_username, '.', 1), ''), 'User'));
    v_last_name := INITCAP(COALESCE(NULLIF(SPLIT_PART(SPLIT_PART(v_email, '.', 2), '@', 1), ''), 'User'));
    
    -- Check if any company exists, if not create one
    SELECT EXISTS(SELECT 1 FROM public.companies LIMIT 1) INTO v_company_exists;
    
    IF NOT v_company_exists THEN
      -- Create a default company
      INSERT INTO public.companies (name, email, created_at, updated_at, created_by)
      VALUES (
        'Default Company',
        v_email,
        NOW(),
        NOW(),
        v_user_id
      )
      RETURNING id INTO v_company_id;
      
      RAISE NOTICE 'Created new company with ID: %', v_company_id;
    ELSE
      -- Get the first company ID
      SELECT id INTO v_company_id FROM public.companies LIMIT 1;
    END IF;
    
    -- Create the user profile
    INSERT INTO public.users (
      auth_user_id,
      email,
      first_name,
      last_name,
      role,
      is_active,
      company_id,
      created_at,
      updated_at,
      created_by
    ) VALUES (
      v_user_id,
      v_email,
      v_first_name,
      v_last_name,
      'admin',
      true,
      v_company_id,
      NOW(),
      NOW(),
      v_user_id
    );
    
    RAISE NOTICE 'Successfully created user profile for %', v_email;
  ELSE
    RAISE NOTICE 'User profile already exists for %', v_email;
  END IF;
  
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'Error creating user profile: %', SQLERRM;
END $$;
