-- Fix for permissions table based on actual schema
-- Your table has: id, screen_name, screen_id, action_name, action, description, is_active, created_at, updated_at

-- Step 1: Update the generate_screen_permissions function to work with your actual column names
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

-- Step 2: Add the unique constraint if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'permissions_screen_id_action_unique'
    ) THEN
        ALTER TABLE permissions ADD CONSTRAINT permissions_screen_id_action_unique UNIQUE(screen_id, action);
    END IF;
END $$;

-- Step 3: Run the function to generate all permissions
SELECT generate_screen_permissions();

-- Step 4: Verify the results
SELECT screen_name, screen_id, action_name, action, description 
FROM permissions 
ORDER BY screen_id, action;
