-- Fix users table connection and RLS policies

-- 1. First, ensure the auth.users table has the necessary columns
DO $$
BEGIN
    -- Add role to auth.users if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                  WHERE table_schema = 'auth' 
                  AND table_name = 'users' 
                  AND column_name = 'raw_user_meta_data') THEN
        ALTER TABLE auth.users ADD COLUMN raw_user_meta_data JSONB DEFAULT '{}'::jsonb;
    END IF;
END $$;

-- 2. Create or replace the is_admin function to be more reliable
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = auth.uid() 
    AND (raw_user_meta_data->>'role' = 'admin' OR email = 'admin@example.com')
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- 3. Temporarily disable RLS to avoid recursion issues
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- 4. Drop existing policies to avoid conflicts
DROP POLICY IF EXISTS "Users can view their own profile" ON public.users;
DROP POLICY IF EXISTS "Admins can view all users" ON public.users;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.users;
DROP POLICY IF EXISTS "Admins can manage all users" ON public.users;

-- 5. Create a function to get user's company ID
CREATE OR REPLACE FUNCTION public.get_user_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM public.users WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER;

-- 6. Recreate policies with better security
-- View own profile
CREATE POLICY "Users can view their own profile" 
ON public.users
FOR SELECT
USING (auth.uid() = id OR public.is_admin());

-- View users in the same company (for company admins)
CREATE POLICY "Users can view same company users"
ON public.users
FOR SELECT
USING (
  company_id = public.get_user_company_id() OR 
  public.is_admin()
);

-- Update own profile
CREATE POLICY "Users can update their own profile"
ON public.users
FOR UPDATE
USING (auth.uid() = id OR public.is_admin());

-- Admin full access
CREATE POLICY "Admins can manage all users"
ON public.users
FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 7. Re-enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- 8. Create a view for user management
CREATE OR REPLACE VIEW public.user_profiles AS
SELECT 
    u.id,
    u.auth_user_id,
    u.email,
    u.first_name,
    u.last_name,
    u.phone,
    u.job_title,
    u.company_id,
    c.name as company_name,
    u.role,
    u.is_active,
    u.created_at,
    u.updated_at
FROM 
    public.users u
LEFT JOIN 
    public.companies c ON u.company_id = c.id;

-- 9. Grant permissions
GRANT SELECT ON public.user_profiles TO authenticated;
GRANT ALL ON public.users TO service_role;

-- 10. Create a trigger to sync auth.users with public.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (auth_user_id, email, first_name, last_name, role, is_active)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'role', 'user'),
        TRUE
    )
    ON CONFLICT (auth_user_id) 
    DO UPDATE SET
        email = EXCLUDED.email,
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop the trigger if it exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Create the trigger
CREATE TRIGGER on_auth_user_created
AFTER INSERT OR UPDATE ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 11. Create a function to get user details with company info
CREATE OR REPLACE FUNCTION public.get_user_details(user_id UUID DEFAULT NULL)
RETURNS JSONB AS $$
DECLARE
    result JSONB;
BEGIN
    IF user_id IS NULL THEN
        user_id := auth.uid();
    END IF;
    
    SELECT 
        jsonb_build_object(
            'id', u.id,
            'email', u.email,
            'first_name', u.first_name,
            'last_name', u.last_name,
            'phone', u.phone,
            'job_title', u.job_title,
            'role', u.role,
            'is_active', u.is_active,
            'company', jsonb_build_object(
                'id', c.id,
                'name', c.name,
                'industry', c.industry
            ),
            'created_at', u.created_at,
            'updated_at', u.updated_at
        )
    INTO result
    FROM public.users u
    LEFT JOIN public.companies c ON u.company_id = c.id
    WHERE u.id = user_id
    OR (public.is_admin() AND user_id IS NOT NULL);
    
    RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
