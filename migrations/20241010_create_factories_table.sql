-- Create the factories table
CREATE TABLE IF NOT EXISTS public.factories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    address TEXT,
    city TEXT,
    state TEXT,
    country TEXT,
    pincode TEXT,
    email TEXT,
    phone TEXT,
    daily_capacity INTEGER,
    is_active BOOLEAN DEFAULT true,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    manager_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

-- Add comments to the table and columns
COMMENT ON TABLE public.factories IS 'Stores information about manufacturing facilities';
COMMENT ON COLUMN public.factories.daily_capacity IS 'Maximum production capacity per day';
COMMENT ON COLUMN public.factories.is_active IS 'Whether the factory is currently active';

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_factories_company_id ON public.factories(company_id);
CREATE INDEX IF NOT EXISTS idx_factories_manager_id ON public.factories(manager_id);

-- Enable Row Level Security
ALTER TABLE public.factories ENABLE ROW LEVEL SECURITY;

-- Create policies for factories
CREATE POLICY "Users can view factories in their company"
ON public.factories
FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.company_id = factories.company_id
    )
);

CREATE POLICY "Admins can manage factories in their company"
ON public.factories
FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.users
        WHERE users.auth_user_id = auth.uid()
        AND users.company_id = factories.company_id
        AND users.role = 'admin'
    )
);

-- Apply the update_updated_at trigger to factories
CREATE TRIGGER update_factories_updated_at
BEFORE UPDATE ON public.factories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create the create_factory function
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
    p_daily_capacity INTEGER,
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

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.create_factory(
    TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, 
    TEXT, TEXT, UUID, UUID, INTEGER, BOOLEAN
) TO authenticated;

-- Add a comment for the function
COMMENT ON FUNCTION public.create_factory IS 'Creates a new factory with the given details. Only accessible by authenticated users.';
