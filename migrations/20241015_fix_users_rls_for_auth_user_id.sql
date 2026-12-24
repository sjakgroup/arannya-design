-- Fix RLS policies to handle both id and auth_user_id lookups

-- 1. Drop existing policies
DROP POLICY IF EXISTS "Users can view their own profile" ON public.users;
DROP POLICY IF EXISTS "Users can view same company users" ON public.users;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.users;
DROP POLICY IF EXISTS "Admins can manage all users" ON public.users;

-- 2. Create a function to check if user can view another user's profile
CREATE OR REPLACE FUNCTION public.can_view_user(target_user_id UUID)
RETURNS boolean AS $$
DECLARE
    current_user_id UUID;
    current_company_id UUID;
    target_company_id UUID;
BEGIN
    -- Get current user's ID
    SELECT id INTO current_user_id FROM auth.users WHERE id = auth.uid() LIMIT 1;
    IF current_user_id IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Check if user is viewing their own profile (by id or auth_user_id)
    IF EXISTS (
        SELECT 1 FROM public.users 
        WHERE (id = target_user_id OR auth_user_id = target_user_id) 
        AND (id = current_user_id OR auth_user_id = current_user_id)
    ) THEN
        RETURN TRUE;
    END IF;
    
    -- Check if current user is an admin
    IF public.is_admin() THEN
        RETURN TRUE;
    END IF;
    
    -- Get current user's company
    SELECT company_id INTO current_company_id 
    FROM public.users 
    WHERE id = current_user_id OR auth_user_id = current_user_id
    LIMIT 1;
    
    IF current_company_id IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Get target user's company
    SELECT company_id INTO target_company_id 
    FROM public.users 
    WHERE id = target_user_id OR auth_user_id = target_user_id
    LIMIT 1;
    
    -- Allow if same company
    RETURN current_company_id = target_company_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Recreate policies with support for both id and auth_user_id

-- View own profile
CREATE POLICY "Users can view their own profile" 
ON public.users
FOR SELECT
USING (public.can_view_user(id));

-- View users in the same company
CREATE POLICY "Users can view same company users"
ON public.users
FOR SELECT
USING (public.can_view_user(id));

-- Update own profile
CREATE POLICY "Users can update their own profile"
ON public.users
FOR UPDATE
USING (public.can_view_user(id));

-- Admin full access
CREATE POLICY "Admins can manage all users"
ON public.users
FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 4. Update the get_user_company_id function to handle both id and auth_user_id
CREATE OR REPLACE FUNCTION public.get_user_company_id()
RETURNS UUID AS $$
  SELECT company_id 
  FROM public.users 
  WHERE id = auth.uid() OR auth_user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER;

-- 5. Update the is_admin function to check both tables
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE (id = auth.uid() OR auth_user_id = auth.uid())
    AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER;
