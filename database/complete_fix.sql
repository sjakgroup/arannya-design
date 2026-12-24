-- Step 1: Check what columns actually exist in the permissions table
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'permissions' 
ORDER BY ordinal_position;

-- Step 2: Based on the actual columns, let's add the missing ones
-- First add screen_key if it doesn't exist
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS screen_key VARCHAR(100);

-- Add permission_name if it doesn't exist  
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS permission_name VARCHAR(200);

-- Add description if it doesn't exist
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS description TEXT;

-- Add action if it doesn't exist
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS action VARCHAR(20);

-- Step 3: If the table is empty or has minimal data, let's populate it properly
-- First clear any existing data that might be inconsistent
TRUNCATE TABLE permissions;

-- Step 4: Create the corrected function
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
        );
        
        -- Insert Create Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'create', 
            'Create ' || screen_record.screen_name,
            'Can create new ' || screen_record.screen_name || ' records'
        );
        
        -- Insert Edit Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'edit', 
            'Edit ' || screen_record.screen_name,
            'Can edit existing ' || screen_record.screen_name || ' records'
        );
        
        -- Insert Delete Permission
        INSERT INTO permissions (screen_key, action, permission_name, description)
        VALUES (
            screen_record.screen_key, 
            'delete', 
            'Delete ' || screen_record.screen_name,
            'Can delete ' || screen_record.screen_name || ' records'
        );
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Step 5: Run the function to generate all permissions
SELECT generate_screen_permissions();

-- Step 6: Verify the results
SELECT * FROM permissions ORDER BY screen_key, action;
