-- Fix missing user profile for existing auth user
DO $$
DECLARE
    v_auth_user_id UUID := '8cfea42d-d646-417d-a387-3e87d72bee03';
    v_email TEXT := 'missionsjak2022@gmail.com';
    v_company_id UUID;
    v_user_id UUID;
BEGIN
    -- Check if user already has a profile
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE auth_user_id = v_auth_user_id) THEN
        -- Get the first company ID to associate with the user
        SELECT id INTO v_company_id FROM public.companies LIMIT 1;
        
        -- If no company exists, create a default one
        IF v_company_id IS NULL THEN
            INSERT INTO public.companies (
                name, 
                email, 
                created_by
            ) VALUES (
                'Default Company',
                v_email,
                v_auth_user_id
            )
            RETURNING id INTO v_company_id;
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
            created_by
        ) VALUES (
            v_auth_user_id,
            v_email,
            'Admin',
            'User',
            'admin',
            true,
            v_company_id,
            v_auth_user_id
        )
        RETURNING id INTO v_user_id;
        
        RAISE NOTICE 'Created user profile with ID: %', v_user_id;
    ELSE
        RAISE NOTICE 'User profile already exists';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Error creating user profile: %', SQLERRM;
END $$;
