-- ============================================
-- Migration: Add Company Secret Key, Roles, and Permissions
-- Description: 
--   - Adds company_secret_key to companies table
--   - Enforces uniqueness on email, phone, and GST
--   - Creates roles and permissions tables
--   - Sets up RLS policies
-- ============================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Add company_secret_key column to companies table
ALTER TABLE companies 
ADD COLUMN IF NOT EXISTS company_secret_key TEXT UNIQUE;

-- Add unique constraints if they don't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_company_email') THEN
        ALTER TABLE companies ADD CONSTRAINT unique_company_email UNIQUE (email);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_company_phone') THEN
        ALTER TABLE companies ADD CONSTRAINT unique_company_phone UNIQUE (phone);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_company_gst') THEN
        ALTER TABLE companies ADD CONSTRAINT unique_company_gst UNIQUE (gst_number);
    END IF;
END $$;

-- Function to generate random secret key
CREATE OR REPLACE FUNCTION generate_company_secret()
RETURNS TRIGGER AS $$
BEGIN
  NEW.company_secret_key := encode(gen_random_bytes(16), 'hex');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to automatically generate secret key
CREATE OR REPLACE TRIGGER set_company_secret_key
BEFORE INSERT ON companies
FOR EACH ROW
EXECUTE FUNCTION generate_company_secret();

-- Create roles table
CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    permissions JSONB NOT NULL DEFAULT '{}',
    is_system_role BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_role_name_per_company UNIQUE (name, company_id)
);

-- Create user_roles table
CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

-- Create factory_access table
CREATE TABLE IF NOT EXISTS factory_access (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    factory_id UUID REFERENCES factories(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_factory_access UNIQUE (user_id, factory_id)
);

-- Create default admin role for existing companies
DO $$
DECLARE
    company_record RECORD;
    admin_role_id UUID;
BEGIN
    FOR company_record IN SELECT id FROM companies LOOP
        INSERT INTO roles (name, description, company_id, is_system_role, permissions)
        VALUES (
            'Super Admin',
            'Full access to all features and settings',
            company_record.id,
            true,
            '{
                "can_manage_users": true,
                "can_manage_roles": true,
                "can_manage_factories": true,
                "can_manage_settings": true,
                "can_view_reports": true,
                "can_export_data": true
            }'::jsonb
        )
        ON CONFLICT (name, company_id) DO NOTHING
        RETURNING id INTO admin_role_id;
        
        -- Assign admin role to company admin users
        IF admin_role_id IS NOT NULL THEN
            INSERT INTO user_roles (user_id, role_id)
            SELECT id, admin_role_id
            FROM auth.users
            WHERE raw_user_meta_data->>'company_id' = company_record.id::text
            AND raw_user_meta_data->>'is_admin' = 'true'
            ON CONFLICT DO NOTHING;
        END IF;
    END LOOP;
END $$;

-- Enable RLS on all tables
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE factory_access ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for companies
CREATE POLICY "Users can view their company's data"
ON companies FOR SELECT
USING (auth.uid() IN (
    SELECT id FROM auth.users 
    WHERE raw_user_meta_data->>'company_id' = id::text
));

CREATE POLICY "Admins can manage their company"
ON companies FOR ALL
USING (EXISTS (
    SELECT 1 FROM user_roles ur
    JOIN roles r ON ur.role_id = r.id
    WHERE ur.user_id = auth.uid()
    AND r.permissions->>'can_manage_settings' = 'true'
));

-- Create RLS policies for roles
CREATE POLICY "Users can view roles in their company"
ON roles FOR SELECT
USING (company_id IN (
    SELECT (raw_user_meta_data->>'company_id')::UUID 
    FROM auth.users 
    WHERE id = auth.uid()
));

CREATE POLICY "Admins can manage roles in their company"
ON roles FOR ALL
USING (EXISTS (
    SELECT 1 FROM user_roles ur
    JOIN roles r ON ur.role_id = r.id
    WHERE ur.user_id = auth.uid()
    AND r.permissions->>'can_manage_roles' = 'true'
    AND r.company_id = roles.company_id
));

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_company_secret_key ON companies(company_secret_key);
CREATE INDEX IF NOT EXISTS idx_roles_company_id ON roles(company_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_factory_access_user_id ON factory_access(user_id);
CREATE INDEX IF NOT EXISTS idx_factory_access_factory_id ON factory_access(factory_id);

-- Update timestamps function
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add triggers for updated_at
DO $$
BEGIN
    -- For roles table
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_roles_modtime') THEN
        CREATE TRIGGER update_roles_modtime
        BEFORE UPDATE ON roles
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
    
    -- For factory_access table
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_factory_access_modtime') THEN
        CREATE TRIGGER update_factory_access_modtime
        BEFORE UPDATE ON factory_access
        FOR EACH ROW EXECUTE FUNCTION update_modified_column();
    END IF;
END $$;
