-- Create factories table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.factories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    location TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    country TEXT,
    phone TEXT,
    email TEXT,
    manager_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_factories_company_id ON public.factories(company_id);
CREATE INDEX IF NOT EXISTS idx_factories_manager_id ON public.factories(manager_id);

-- Add RLS policies
ALTER TABLE public.factories ENABLE ROW LEVEL SECURITY;

-- Policy to allow users to view factories in their company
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

-- Policy to allow admins to manage all factories in their company
CREATE POLICY "Admins can manage factories in their company"
ON public.factories
FOR ALL
USING (
    company_id IN (
        SELECT company_id 
        FROM public.users 
        WHERE auth_user_id = auth.uid() AND role = 'admin'
    )
);

-- Policy to allow factory managers to update their factories
CREATE POLICY "Factory managers can update their factories"
ON public.factories
FOR UPDATE
USING (
    manager_id IN (
        SELECT id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
    )
);

-- Create function to get user's factories
CREATE OR REPLACE FUNCTION public.get_user_factories(p_user_id UUID)
RETURNS TABLE (
    id UUID,
    name TEXT,
    location TEXT,
    is_active BOOLEAN,
    can_manage BOOLEAN
) 
LANGUAGE plpgsql 
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        f.id,
        f.name,
        COALESCE(f.location, f.city || ', ' || f.state) as location,
        f.is_active,
        CASE 
            WHEN u.role = 'admin' OR f.manager_id = p_user_id THEN true
            ELSE false
        END as can_manage
    FROM 
        public.factories f
    JOIN 
        public.users u ON f.company_id = u.company_id
    WHERE 
        u.id = p_user_id
        AND f.is_active = true
    ORDER BY 
        f.name;
END;
$$;

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_factory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update updated_at column
CREATE TRIGGER update_factories_updated_at
BEFORE UPDATE ON public.factories
FOR EACH ROW
EXECUTE FUNCTION public.update_factory_updated_at();

-- Create function to check factory access
CREATE OR REPLACE FUNCTION public.check_factory_access(
    p_factory_id UUID,
    p_user_id UUID
)
RETURNS BOOLEAN 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    has_access BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 
        FROM public.factories f
        JOIN public.users u ON f.company_id = u.company_id
        WHERE f.id = p_factory_id 
        AND u.id = p_user_id
        AND (u.role = 'admin' OR f.manager_id = p_user_id)
    ) INTO has_access;
    
    RETURN has_access;
END;
$$;
