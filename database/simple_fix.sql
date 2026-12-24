-- Simple fix for the permissions table issue
-- Run this directly in your database using any SQL client

-- First, let's see what columns exist in the permissions table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'permissions';

-- If screen_key column doesn't exist, add it
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS screen_key VARCHAR(100);

-- If you need to populate screen_key based on existing data, run this:
UPDATE permissions SET screen_key = 
    CASE 
        WHEN permission_name LIKE '%Machine%' THEN 'machine_list'
        WHEN permission_name LIKE '%Factory%' THEN 'factory_recruitment'
        WHEN permission_name LIKE '%Source%' THEN 'source_pay'
        WHEN permission_name LIKE '%Grade%' THEN 'grades'
        WHEN permission_name LIKE '%Tailor%' THEN 'tailor_categories'
        WHEN permission_name LIKE '%Company Machine%' THEN 'company_machines'
        WHEN permission_name LIKE '%Department%' THEN 'departments'
        WHEN permission_name LIKE '%System Role%' THEN 'system_roles'
        WHEN permission_name LIKE '%Dept System Role%' THEN 'dept_system_roles'
        WHEN permission_name LIKE '%Company%' THEN 'company'
        WHEN permission_name LIKE '%User Profile%' THEN 'user_profile'
        WHEN permission_name LIKE '%Factory Setting%' THEN 'factories'
        WHEN permission_name LIKE '%Email%' THEN 'email'
        WHEN permission_name LIKE '%Integration%' THEN 'integrations'
        WHEN permission_name LIKE '%TV Display%' THEN 'tv_display'
        WHEN permission_name LIKE '%Attendance%' THEN 'attendance'
        WHEN permission_name LIKE '%User%' THEN 'users'
        WHEN permission_name LIKE '%Role%' THEN 'roles_permissions'
        ELSE 'unknown'
    END
WHERE screen_key IS NULL;

-- Make the column NOT NULL if it's now populated
-- ALTER TABLE permissions ALTER COLUMN screen_key SET NOT NULL;

-- Create the fixed function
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

-- Run the function to generate permissions
SELECT generate_screen_permissions();
