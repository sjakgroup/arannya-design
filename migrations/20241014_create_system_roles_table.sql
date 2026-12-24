-- Create system_roles table
CREATE TABLE IF NOT EXISTS public.system_roles (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    key TEXT NOT NULL UNIQUE,
    description TEXT,
    status BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.system_roles ENABLE ROW LEVEL SECURITY;

-- Create policies for system_roles
CREATE POLICY "Enable read access for all users" 
ON public.system_roles
FOR SELECT 
TO authenticated, anon
USING (true);

CREATE POLICY "Enable insert for authenticated users only"
ON public.system_roles
FOR INSERT 
TO authenticated
WITH CHECK (true);

CREATE POLICY "Enable update for authenticated users"
ON public.system_roles
FOR UPDATE 
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Enable delete for authenticated users"
ON public.system_roles
FOR DELETE 
TO authenticated
USING (true);

-- Create a trigger to update the updated_at column
CREATE OR REPLACE FUNCTION update_system_roles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_system_roles_updated_at
BEFORE UPDATE ON public.system_roles
FOR EACH ROW
EXECUTE FUNCTION update_system_roles_updated_at();

-- Add comments
COMMENT ON TABLE public.system_roles IS 'Stores system roles and their permissions';
COMMENT ON COLUMN public.system_roles.name IS 'Display name of the role';
COMMENT ON COLUMN public.system_roles.key IS 'Unique key for the role (e.g., ROLE_ADMIN)';
COMMENT ON COLUMN public.system_roles.description IS 'Description of the role and its permissions';
COMMENT ON COLUMN public.system_roles.status IS 'Whether the role is active';

-- Insert default roles if they don't exist
INSERT INTO public.system_roles (name, key, description, status)
VALUES 
    ('Administrator', 'ROLE_ADMIN', 'Full system access', true),
    ('Manager', 'ROLE_MANAGER', 'Can manage users and content', true),
    ('Supervisor', 'ROLE_SUPERVISOR', 'Can view and manage assigned areas', true),
    ('User', 'ROLE_USER', 'Standard user with basic access', true)
ON CONFLICT (key) DO NOTHING;
