-- Add daily_capacity column to factories table
ALTER TABLE public.factories 
ADD COLUMN IF NOT EXISTS daily_capacity INTEGER,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Update the create_factory function to match the existing table structure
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
    p_manager_id UUID,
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
BEGIN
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
        auth.uid()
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

-- Update the comment on the function
COMMENT ON FUNCTION public.create_factory IS 'Creates a new factory with the given details. Only accessible by authenticated users.';

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.create_factory(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, 
    TEXT, TEXT, UUID, UUID, INTEGER, BOOLEAN
) TO authenticated;

-- Add comment for the daily_capacity column
COMMENT ON COLUMN public.factories.daily_capacity IS 'Maximum production capacity per day';
