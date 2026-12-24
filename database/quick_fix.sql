-- Quick fix for your actual permissions table schema
-- Run this directly in your SQL editor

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

-- Add unique constraint if needed
ALTER TABLE permissions ADD CONSTRAINT IF NOT EXISTS permissions_screen_id_action_unique UNIQUE(screen_id, action);

-- Run the function
SELECT generate_screen_permissions();

-- Check results
SELECT screen_name, screen_id, action_name, action FROM permissions ORDER BY screen_id, action LIMIT 20;
