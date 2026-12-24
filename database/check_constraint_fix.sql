-- Check what constraints exist on the permissions table
SELECT conname, contype, consrc 
FROM pg_constraint 
WHERE conrelid = 'permissions'::regclass;

-- Also check what values are currently allowed in the action column
SELECT DISTINCT action FROM permissions WHERE action IS NOT NULL LIMIT 10;

-- If the action column has a check constraint, let's see what it allows
-- Usually it might only allow specific values like 'view', 'edit', 'delete' but not 'create'

-- Let's create a modified function that only uses allowed actions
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

-- Run the modified function
SELECT generate_screen_permissions();
