-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Companies table
CREATE TABLE IF NOT EXISTS public.companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    industry TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    gst_number TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

-- Users table
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    phone TEXT,
    job_title TEXT,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ,
    created_by UUID REFERENCES auth.users(id)
);

-- Create the create_company_with_admin stored procedure
CREATE OR REPLACE FUNCTION public.create_company_with_admin(
    admin_email TEXT,
    admin_first_name TEXT,
    admin_last_name TEXT,
    admin_phone TEXT,
    admin_id UUID,
    company_name TEXT,
    industry TEXT,
    company_email TEXT,
    company_phone TEXT,
    company_address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    gst_number TEXT
) 
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    new_company_id UUID;
    new_user_id UUID;
    result JSONB;
BEGIN
    -- Insert company
    INSERT INTO public.companies (
        name, 
        industry, 
        email, 
        phone, 
        address, 
        city, 
        state, 
        pincode, 
        gst_number,
        created_by
    ) VALUES (
        company_name,
        industry,
        company_email,
        company_phone,
        company_address,
        city,
        state,
        pincode,
        gst_number,
        admin_id
    )
    RETURNING id INTO new_company_id;
    
    -- Create admin user profile in public.users
    INSERT INTO public.users (
        auth_user_id,
        email,
        first_name,
        last_name,
        phone,
        company_id,
        role,
        is_active,
        created_by
    ) VALUES (
        admin_id,
        admin_email,
        admin_first_name,
        admin_last_name,
        admin_phone,
        new_company_id,
        'admin',
        true,
        admin_id
    )
    RETURNING id INTO new_user_id;
    
    -- Return success with IDs
    result := jsonb_build_object(
        'success', true,
        'company_id', new_company_id,
        'user_id', new_user_id
    );
    
    RETURN result;
    
EXCEPTION WHEN OTHERS THEN
    -- Rollback in case of error
    RAISE EXCEPTION 'Error creating company and admin: %', SQLERRM;
END;
$$;

-- Set up Row Level Security
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Create policies for companies
CREATE POLICY "Users can view their own company" 
ON public.companies 
FOR SELECT 
USING (auth.uid() = created_by);

CREATE POLICY "Admins can manage their company" 
ON public.companies
FOR ALL
USING (auth.uid() = created_by);

-- Create policies for users
CREATE POLICY "Users can view their own profile"
ON public.users
FOR SELECT
USING (auth.uid() = auth_user_id);

CREATE POLICY "Admins can manage users in their company"
ON public.users
FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.users AS admins
        WHERE admins.auth_user_id = auth.uid() 
        AND admins.role = 'admin' 
        AND admins.company_id = users.company_id
    )
);

-- Create a trigger to update the updated_at column
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply the trigger to companies table
CREATE TRIGGER update_companies_updated_at
BEFORE UPDATE ON public.companies
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Apply the trigger to users table
CREATE TRIGGER update_users_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
