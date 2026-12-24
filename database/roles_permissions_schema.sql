-- Roles & Permissions Database Schema
-- Exact ERO Admin Architecture

-- Screens Mapping Table
CREATE TABLE IF NOT EXISTS screens (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    screen_key VARCHAR(100) UNIQUE NOT NULL,
    screen_name VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL, -- Masters, Settings, User Management, T&A Tracking, Finance, etc.
    icon VARCHAR(50),
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Permissions Table
CREATE TABLE IF NOT EXISTS permissions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    screen_key VARCHAR(100) NOT NULL,
    action VARCHAR(20) NOT NULL, -- view, create, edit, delete
    permission_name VARCHAR(200) NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(screen_key, action)
);

-- Roles Table
CREATE TABLE IF NOT EXISTS roles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Role Permissions Junction Table
CREATE TABLE IF NOT EXISTS role_permissions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(role_id, permission_id)
);

-- Insert all screens from Masters and Settings
INSERT INTO screens (screen_key, screen_name, category, icon, sort_order) VALUES
-- Masters Category
('machine_list', 'Machine List', 'Masters', 'fas fa-cogs', 1),
('factory_recruitment', 'Factory Recruitment', 'Masters', 'fas fa-industry', 2),
('source_pay', 'Source Pay', 'Masters', 'fas fa-money-bill-wave', 3),
('grades', 'Grades', 'Masters', 'fas fa-layer-group', 4),
('tailor_categories', 'Tailor Categories', 'Masters', 'fas fa-cut', 5),
('company_machines', 'Company Machines', 'Masters', 'fas fa-tools', 6),
('departments', 'Departments', 'Masters', 'fas fa-building', 7),
('system_roles', 'System Roles', 'Masters', 'fas fa-user-shield', 8),
('dept_system_roles', 'Department System Roles', 'Masters', 'fas fa-users-cog', 9),

-- Settings Category
('company', 'Company', 'Settings', 'fas fa-building', 1),
('user_profile', 'User Profile', 'Settings', 'fas fa-user', 2),
('factories', 'Factories', 'Settings', 'fas fa-industry', 3),
('email', 'Email', 'Settings', 'fas fa-envelope', 4),
('integrations', 'Integrations', 'Settings', 'fas fa-plug', 5),
('tv_display', 'TV Display', 'Settings', 'fas fa-tv', 6),
('attendance', 'Attendance', 'Settings', 'fas fa-clock', 7),

-- User Management Category
('users', 'Users', 'User Management', 'fas fa-users', 1),
('roles_permissions', 'Roles & Permissions', 'User Management', 'fas fa-shield-alt', 2)

ON CONFLICT (screen_key) DO NOTHING;

-- Function to auto-generate permissions for all screens
CREATE OR REPLACE FUNCTION generate_screen_permissions()
RETURNS void AS $$
DECLARE
    screen_record RECORD;
BEGIN
    FOR screen_record IN SELECT screen_key, screen_name FROM screens WHERE is_active = true LOOP
        -- Insert View Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'view', 
            'View ' || screen_record.screen_name,
            'Can view ' || screen_record.screen_name || ' screen and data'
        ) ON CONFLICT (screen_key, action) DO NOTHING;
        
        -- Insert Create Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'create', 
            'Create ' || screen_record.screen_name,
            'Can create new ' || screen_record.screen_name || ' records'
        ) ON CONFLICT (screen_key, action) DO NOTHING;
        
        -- Insert Edit Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'edit', 
            'Edit ' || screen_record.screen_name,
            'Can edit existing ' || screen_record.screen_name || ' records'
        ) ON CONFLICT (screen_key, action) DO NOTHING;
        
        -- Insert Delete Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'delete', 
            'Delete ' || screen_record.screen_name,
            'Can delete ' || screen_record.screen_name || ' records'
        ) ON CONFLICT (screen_key, action) DO NOTHING;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Generate permissions for all existing screens
SELECT generate_screen_permissions();

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_permissions_screen_key ON permissions(screen_key);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id ON role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id ON role_permissions(permission_id);
CREATE INDEX IF NOT EXISTS idx_screens_category ON screens(category);
CREATE INDEX IF NOT EXISTS idx_screens_active ON screens(is_active);
