-- Create user_factory_access table
CREATE TABLE IF NOT EXISTS public.user_factory_access (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    factory_id UUID NOT NULL REFERENCES public.factories(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    UNIQUE(user_id, factory_id)
);

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_user_factory_access_user_id ON public.user_factory_access(user_id);
CREATE INDEX IF NOT EXISTS idx_user_factory_access_factory_id ON public.user_factory_access(factory_id);

-- Enable Row Level Security
ALTER TABLE public.user_factory_access ENABLE ROW LEVEL SECURITY;

-- Policy to allow users to view their own factory access
CREATE POLICY "Users can view their own factory access"
ON public.user_factory_access
FOR SELECT
USING (
    user_id IN (
        SELECT id 
        FROM public.users 
        WHERE auth_user_id = auth.uid()
    )
);

-- Policy to allow admins to manage factory access for users in their company
CREATE POLICY "Admins can manage factory access for users in their company"
ON public.user_factory_access
FOR ALL
USING (
    EXISTS (
        SELECT 1 
        FROM public.users u
        JOIN public.factories f ON user_factory_access.factory_id = f.id
        WHERE 
            (u.id = user_factory_access.user_id OR u.role = 'admin')
            AND u.company_id = f.company_id
            AND u.auth_user_id = auth.uid()
            AND u.role = 'admin'
    )
);

-- Policy to allow factory managers to view factory access for their factories
CREATE POLICY "Factory managers can view factory access for their factories"
ON public.user_factory_access
FOR SELECT
USING (
    factory_id IN (
        SELECT id 
        FROM public.factories 
        WHERE manager_id IN (
            SELECT id 
            FROM public.users 
            WHERE auth_user_id = auth.uid()
        )
    )
);

-- Function to check if a user has access to a factory
CREATE OR REPLACE FUNCTION public.has_factory_access(
    p_user_id UUID,
    p_factory_id UUID
)
RETURNS BOOLEAN 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    has_access BOOLEAN;
    user_role TEXT;
BEGIN
    -- Check if user is admin
    SELECT role INTO user_role
    FROM public.users
    WHERE id = p_user_id;
    
    IF user_role = 'admin' THEN
        -- Admins have access to all factories in their company
        SELECT EXISTS (
            SELECT 1 
            FROM public.factories f
            JOIN public.users u ON f.company_id = u.company_id
            WHERE f.id = p_factory_id AND u.id = p_user_id
        ) INTO has_access;
    ELSE
        -- Regular users need explicit access or be the manager
        SELECT EXISTS (
            SELECT 1 
            FROM (
                -- Check if user has explicit access
                SELECT 1 
                FROM public.user_factory_access ufa
                WHERE ufa.user_id = p_user_id AND ufa.factory_id = p_factory_id
                
                UNION
                
                -- Check if user is the factory manager
                SELECT 1 
                FROM public.factories f
                WHERE f.id = p_factory_id AND f.manager_id = p_user_id
                
                UNION
                
                -- Check if user is the creator of the factory
                SELECT 1
                FROM public.factories f
                WHERE f.id = p_factory_id AND f.created_by = auth.uid()
            ) t
        ) INTO has_access;
    END IF;
    
    RETURN COALESCE(has_access, FALSE);
END;
$$;

-- Function to get user's accessible factories
CREATE OR REPLACE FUNCTION public.get_accessible_factories(p_user_id UUID)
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
            WHEN u.role = 'admin' OR f.manager_id = p_user_id OR f.created_by = auth.uid() THEN true
            ELSE false
        END as can_manage
    FROM 
        public.factories f
    JOIN 
        public.users u ON f.company_id = u.company_id
    WHERE 
        (u.id = p_user_id AND u.role = 'admin')
        OR f.manager_id = p_user_id
        OR f.created_by = auth.uid()
        OR EXISTS (
            SELECT 1 
            FROM public.user_factory_access ufa 
            WHERE ufa.user_id = p_user_id AND ufa.factory_id = f.id
        )
    ORDER BY 
        f.name;
END;
$$;
