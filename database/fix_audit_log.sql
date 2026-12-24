-- Check the actual structure of role_audit_log table
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'role_audit_log' 
ORDER BY ordinal_position;

-- If the table doesn't exist or has wrong columns, create/update it
CREATE TABLE IF NOT EXISTS role_audit_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    role_id UUID,
    user_id UUID,
    action VARCHAR(50) NOT NULL, -- 'created', 'updated', 'deleted'
    old_values JSONB,
    new_values JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- If created_at column is missing, add it
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'role_audit_log' 
        AND column_name = 'created_at'
    ) THEN
        ALTER TABLE role_audit_log ADD COLUMN created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    END IF;
END $$;
