-- Fix factories table integration

-- 1. First drop the existing function if it exists
DROP FUNCTION IF EXISTS public.get_user_factories(uuid);

-- 2. Fix foreign key to reference public.users instead of auth.users
ALTER TABLE IF EXISTS factories 
DROP CONSTRAINT IF EXISTS factories_manager_id_fkey;

ALTER TABLE IF EXISTS factories
ADD CONSTRAINT factories_manager_id_fkey 
FOREIGN KEY (manager_id) 
REFERENCES public.users(id) 
ON DELETE SET NULL;

-- 3. Ensure company_id is properly set and not null
ALTER TABLE IF EXISTS factories 
ALTER COLUMN company_id SET NOT NULL;

-- 4. Recreate the function with correct return type
CREATE OR REPLACE FUNCTION public.get_user_factories(p_user_id UUID)
RETURNS TABLE (
    id UUID,
    name TEXT,
    location TEXT,
    is_active BOOLEAN,
    can_manage BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        f.id,
        f.name,
        f.location,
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Set up proper RLS policies
DO $$
BEGIN
    -- Enable RLS if not already enabled
    EXECUTE 'ALTER TABLE public.factories ENABLE ROW LEVEL SECURITY';
    
    -- Drop existing policies to avoid conflicts
    EXECUTE 'DROP POLICY IF EXISTS "Enable read access for user''s company factories" ON public.factories';
    EXECUTE 'DROP POLICY IF EXISTS "Enable update for factory managers and admins" ON public.factories';
    
    -- Create new policies
    EXECUTE '
    CREATE POLICY "Enable read access for user''s company factories" 
    ON public.factories
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id 
            FROM public.users 
            WHERE id = auth.uid()
        )
    )';
    
    EXECUTE '
    CREATE POLICY "Enable update for factory managers and admins"
    ON public.factories
    FOR UPDATE
    USING (
        manager_id = auth.uid() 
        OR EXISTS (
            SELECT 1 FROM public.users 
            WHERE id = auth.uid() AND role = ''admin''
        )
    )';
END $$;
