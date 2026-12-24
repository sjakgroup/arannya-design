-- Create a function to allow admins to create users without email verification
CREATE OR REPLACE FUNCTION public.create_user_without_verification(
    email TEXT,
    password TEXT,
    first_name TEXT,
    last_name TEXT,
    phone TEXT,
    company_id UUID,
    role TEXT DEFAULT 'user',
    admin_id UUID
) 
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    new_auth_user_id UUID;
    new_user_id UUID;
    result JSONB;
BEGIN
    -- Check if admin has permission to create users
    IF NOT EXISTS (
        SELECT 1 FROM auth.users 
        WHERE id = admin_id 
        AND raw_user_meta_data->>'role' = 'admin'
    ) THEN
        RETURN jsonb_build_object('error', 'Unauthorized: Only admins can create users');
    END IF;

    -- Create auth user without email confirmation
    INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        is_super_admin,
        last_sign_in_at,
        created_at,
        updated_at,
        raw_user_meta_data
    ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        gen_random_uuid(),
        'authenticated',
        'authenticated',
        email,
        crypt(password, gen_salt('bf')),
        NOW(), -- Auto-confirm email
        false,
        NULL,
        NOW(),
        NOW(),
        jsonb_build_object(
            'provider', 'email',
            'providers', ARRAY['email'],
            'role', role
        )
    )
    RETURNING id INTO new_auth_user_id;

    -- Create user profile in public.users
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
        new_auth_user_id,
        email,
        first_name,
        last_name,
        phone,
        company_id,
        role,
        true,
        admin_id
    )
    RETURNING id INTO new_user_id;

    -- Return success with user IDs
    RETURN jsonb_build_object(
        'success', true,
        'auth_user_id', new_auth_user_id,
        'user_id', new_user_id,
        'message', 'User created successfully without email verification'
    );
EXCEPTION WHEN OTHERS THEN
    -- If there's an error, clean up any created records
    IF new_auth_user_id IS NOT NULL THEN
        DELETE FROM auth.users WHERE id = new_auth_user_id;
    END IF;
    IF new_user_id IS NOT NULL THEN
        DELETE FROM public.users WHERE id = new_user_id;
    END IF;
    
    RETURN jsonb_build_object('error', SQLERRM);
END;
$$;
