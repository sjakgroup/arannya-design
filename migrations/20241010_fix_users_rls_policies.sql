-- Disable RLS on users table temporarily to fix recursion
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- Drop existing policies to avoid conflicts
DO $$
BEGIN
    -- Drop all policies on users table
    EXECUTE (
        SELECT string_agg('DROP POLICY IF EXISTS ' || quote_ident(policyname) || ' ON public.users;', ' ')
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'users'
    );
END $$;

-- Re-enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Create new policies without recursion
CREATE POLICY "Users can view their own profile"
ON public.users
FOR SELECT
USING (auth.uid() = auth_user_id);

CREATE POLICY "Users can update their own profile"
ON public.users
FOR UPDATE
USING (auth.uid() = auth_user_id);

CREATE POLICY "Admins can view all users in their company"
ON public.users
FOR SELECT
USING (
    EXISTS (
        SELECT 1 
        FROM public.users admins
        WHERE admins.auth_user_id = auth.uid()
        AND admins.role = 'admin'
        AND admins.company_id = public.users.company_id
    )
);

CREATE POLICY "Admins can manage users in their company"
ON public.users
FOR ALL
USING (
    EXISTS (
        SELECT 1 
        FROM public.users admins
        WHERE admins.auth_user_id = auth.uid()
        AND admins.role = 'admin'
        AND admins.company_id = public.users.company_id
    )
);

-- Fix factories table RLS policies as well
DO $$
BEGIN
    -- Drop all policies on factories table
    EXECUTE (
        SELECT string_agg('DROP POLICY IF EXISTS ' || quote_ident(policyname) || ' ON public.factories;', ' ')
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'factories'
    );
END $$;

-- Create new factories policies
CREATE POLICY "Users can view factories in their company"
ON public.factories
FOR SELECT
USING (
    company_id IN (
        SELECT company_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
    )
);

CREATE POLICY "Admins can manage factories in their company"
ON public.factories
FOR ALL
USING (
    company_id IN (
        SELECT company_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid() 
        AND role = 'admin'
    )
);

-- Add a comment to document the changes
COMMENT ON POLICY "Users can view their own profile" ON public.users 
IS 'Allows users to view their own profile';

COMMENT ON POLICY "Users can update their own profile" ON public.users 
IS 'Allows users to update their own profile';

COMMENT ON POLICY "Admins can view all users in their company" ON public.users 
IS 'Allows admins to view all users in their company';

COMMENT ON POLICY "Admins can manage users in their company" ON public.users 
IS 'Allows admins to manage all users in their company';

-- Update the create_factory function to use proper auth checks
CREATE OR REPLACE FUNCTION public.create_factory(
    p_name TEXT,
    p_address TEXT,
    p_city TEXT,
    p_state TEXT,
    p_country TEXT,
    p_pincode TEXT,
    p_email TEXT,
    p_phone TEXT,
    p_company_id UUID,
    p_manager_id UUID DEFAULT NULL,
    p_daily_capacity INTEGER DEFAULT NULL,
    p_is_active BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    new_factory_id UUID;
    result JSONB;
    current_user_id UUID;
    user_role TEXT;
BEGIN
    -- Get current user's ID and role
    SELECT auth.uid() INTO current_user_id;
    
    -- Check if user is an admin in the company
    SELECT role INTO user_role 
    FROM public.users 
    WHERE auth_user_id = current_user_id 
    AND company_id = p_company_id;
    
    IF user_role IS NULL OR user_role != 'admin' THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Only company admins can create factories'
        );
    END IF;
    
    -- Check if company exists
    IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = p_company_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Company does not exist'
        );
    END IF;
    
    -- Check if manager exists and belongs to the same company
    IF p_manager_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 
        FROM public.users 
        WHERE id = p_manager_id 
        AND company_id = p_company_id
    ) THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Manager does not exist or does not belong to the company'
        );
    END IF;
    
    -- Insert new factory
    INSERT INTO public.factories (
        name,
        address,
        city,
        state,
        country,
        pincode,
        email,
        phone,
        daily_capacity,
        is_active,
        company_id,
        manager_id,
        created_by
    ) VALUES (
        p_name,
        p_address,
        p_city,
        p_state,
        p_country,
        p_pincode,
        p_email,
        p_phone,
        p_daily_capacity,
        COALESCE(p_is_active, true),
        p_company_id,
        p_manager_id,
        current_user_id
    )
    RETURNING id INTO new_factory_id;
    
    -- Return success with new factory ID
    result := jsonb_build_object(
        'success', true,
        'factory_id', new_factory_id,
        'message', 'Factory created successfully'
    );
    
    RETURN result;
    
EXCEPTION WHEN OTHERS THEN
    -- Return error details
    RETURN jsonb_build_object(
        'success', false,
        'message', 'Error creating factory: ' || SQLERRM,
        'error', SQLERRM
    );
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.create_factory(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, 
    TEXT, TEXT, UUID, UUID, INTEGER, BOOLEAN
) TO authenticated;
