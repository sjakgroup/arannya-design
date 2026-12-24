-- Create a function to create a user with profile in a single transaction
CREATE OR REPLACE FUNCTION public.create_user_with_profile(
  p_email TEXT,
  p_password TEXT,
  p_first_name TEXT,
  p_last_name TEXT,
  p_phone TEXT,
  p_company_id UUID,
  p_role TEXT,
  p_created_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_auth_user_id UUID;
  new_user_id UUID;
  result JSONB;
  admin_user RECORD;
BEGIN
  -- Verify the creator has admin privileges
  SELECT * INTO admin_user 
  FROM public.users 
  WHERE auth_user_id = p_created_by 
  AND role = 'admin' 
  AND company_id = p_company_id
  LIMIT 1;
  
  IF admin_user IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Unauthorized: Only company admins can create users'
    );
  END IF;
  
  -- Create auth user
  BEGIN
    new_auth_user_id := auth.uid();
    
    -- Set the role to service_role to bypass RLS for this operation
    SET LOCAL request.jwt.claim.role = 'service_role';
    SET LOCAL request.jwt.claim.sub = 'create_user_function';
    
    -- Create the auth user
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      is_super_admin,
      created_at,
      updated_at,
      raw_app_meta_data,
      raw_user_meta_data,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      new_auth_user_id,
      'authenticated',
      'authenticated',
      p_email,
      crypt(p_password, gen_salt('bf')), -- Hash the password
      NOW(), -- Auto-confirm the email
      false, -- Not a super admin
      NOW(),
      NOW(),
      jsonb_build_object(
        'provider', 'email',
        'providers', jsonb_build_array('email')
      ),
      jsonb_build_object(
        'first_name', p_first_name,
        'last_name', p_last_name,
        'full_name', p_first_name || ' ' || p_last_name,
        'phone', p_phone,
        'role', p_role,
        'company_id', p_company_id
      ),
      '',
      '',
      '',
      ''
    );
    
    -- Create the user profile in the public.users table
    INSERT INTO public.users (
      auth_user_id,
      email,
      first_name,
      last_name,
      phone,
      company_id,
      role,
      is_active,
      created_by,
      created_at,
      updated_at
    ) VALUES (
      new_auth_user_id,
      p_email,
      p_first_name,
      p_last_name,
      p_phone,
      p_company_id,
      p_role,
      true,
      p_created_by,
      NOW(),
      NOW()
    )
    RETURNING id INTO new_user_id;
    
    -- Return success with user IDs
    result := jsonb_build_object(
      'success', true,
      'message', 'User created successfully',
      'user_id', new_user_id,
      'auth_user_id', new_auth_user_id
    );
    
    RETURN result;
    
  EXCEPTION WHEN OTHERS THEN
    -- If there's an error, clean up any created records
    IF new_auth_user_id IS NOT NULL THEN
      DELETE FROM auth.users WHERE id = new_auth_user_id;
    END IF;
    
    -- Re-raise the error
    RAISE EXCEPTION 'Error creating user: %', SQLERRM;
  END;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.create_user_with_profile(
  TEXT, TEXT, TEXT, TEXT, TEXT, UUID, TEXT, UUID
) TO authenticated;
