-- Complete setup without IF NOT EXISTS for constraints
-- Run this entire script at once

-- Step 1: Create the screens table
CREATE TABLE IF NOT EXISTS screens (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    screen_key VARCHAR(100) UNIQUE NOT NULL,
    screen_name VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL,
    icon VARCHAR(50),
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Step 2: Insert all screens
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

-- Step 3: Create the generate_screen_permissions function
CREATE OR REPLACE FUNCTION generate_screen_permissions()
RETURNS void AS $$
DECLARE
    screen_record RECORD;
BEGIN
    FOR screen_record IN SELECT screen_key, screen_name FROM screens WHERE is_active = true LOOP
        -- Insert View Permission
        INSERT INTO permissions (screen_name, screen_id, action_name, action, description, is_active)
        VALUES (
            screen_record.screen_name, 
            screen_record.screen_key,
            'View ' || screen_record.screen_name,
            'view', 
            'Can view ' || screen_record.screen_name || ' screen and data',
            true
        ) ON CONFLICT (screen_id, action) DO NOTHING;
        
        -- Insert Create Permission
        INSERT INTO permissions (screen_name, screen_id, action_name, action, description, is_active)
        VALUES (
            screen_record.screen_name, 
            screen_record.screen_key,
            'Create ' || screen_record.screen_name,
            'create', 
            'Can create new ' || screen_record.screen_name || ' records',
            true
        ) ON CONFLICT (screen_id, action) DO NOTHING;
        
        -- Insert Edit Permission
        INSERT INTO permissions (screen_name, screen_id, action_name, action, description, is_active)
        VALUES (
            screen_record.screen_name, 
            screen_record.screen_key,
            'Edit ' || screen_record.screen_name,
            'edit', 
            'Can edit existing ' || screen_record.screen_name || ' records',
            true
        ) ON CONFLICT (screen_id, action) DO NOTHING;
        
        -- Insert Delete Permission
        INSERT INTO permissions (screen_name, screen_id, action_name, action, description, is_active)
        VALUES (
            screen_record.screen_name, 
            screen_record.screen_key,
            'Delete ' || screen_record.screen_name,
            'delete', 
            'Can delete ' || screen_record.screen_name || ' records',
            true
        ) ON CONFLICT (screen_id, action) DO NOTHING;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Step 4: Add unique constraint (without IF NOT EXISTS)
DO $$
BEGIN
    -- Check if constraint exists before adding it
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'permissions_screen_id_action_unique'
        AND conrelid = 'permissions'::regclass
    ) THEN
        ALTER TABLE permissions ADD CONSTRAINT permissions_screen_id_action_unique UNIQUE(screen_id, action);
    END IF;
END $$;

-- Step 5: Run the function to generate all permissions
SELECT generate_screen_permissions();

-- Step 6: Verify the results
SELECT screen_name, screen_id, action_name, action, description 
FROM permissions 
ORDER BY screen_id, action;
