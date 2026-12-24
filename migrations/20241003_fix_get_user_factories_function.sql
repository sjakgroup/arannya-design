-- Fix the get_user_factories function to use the correct table name (users instead of profiles)
CREATE OR REPLACE FUNCTION public.get_user_factories(p_user_id UUID)
RETURNS TABLE (
    id UUID,
    name TEXT,
    location TEXT,
    phone TEXT,
    email TEXT,
    is_active BOOLEAN,
    can_manage BOOLEAN
) 
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT 
        f.id,
        f.name,
        f.location,
        f.phone,
        f.email,
        f.is_active,
        COALESCE(fa.can_manage, false) as can_manage
    FROM 
        public.factories f
    LEFT JOIN 
        public.factory_access fa ON f.id = fa.factory_id AND fa.user_id = p_user_id
    WHERE 
        f.is_active = true
        AND (
            -- User is admin
            EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id AND role = 'admin')
            -- User is the factory manager
            OR f.manager_id = p_user_id
            -- User has explicit access
            OR fa.user_id = p_user_id
        )
    ORDER BY 
        f.name;
$$;
