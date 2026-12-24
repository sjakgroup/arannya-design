-- Migration script to fix permissions table schema
-- This will add the missing screen_key column and update the table structure

-- First, let's check if the column exists and add it if it doesn't
DO $$
BEGIN
    -- Check if screen_key column exists in permissions table
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name='permissions' 
        AND column_name='screen_key'
    ) THEN
        -- Add the missing screen_key column
        ALTER TABLE permissions ADD COLUMN screen_key VARCHAR(100);
        
        -- Create a temporary mapping to populate screen_key
        -- This is a basic mapping - you may need to adjust based on your actual data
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
            END;
            
        -- Make the column NOT NULL after populating it
        ALTER TABLE permissions ALTER COLUMN screen_key SET NOT NULL;
        
        -- Add the unique constraint
        ALTER TABLE permissions ADD CONSTRAINT permissions_screen_key_action_unique UNIQUE(screen_key, action);
        
        RAISE NOTICE 'screen_key column added and populated successfully';
    ELSE
        RAISE NOTICE 'screen_key column already exists';
    END IF;
END $$;

-- Update the generate_screen_permissions function to work with the corrected schema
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
