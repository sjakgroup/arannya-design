-- First, let's check the current constraint on the profiles table
DO $$
BEGIN
    -- Check if the constraint exists
    IF EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'profiles_role_check' 
        AND table_name = 'profiles'
    ) THEN
        -- Drop the existing constraint if it exists
        EXECUTE 'ALTER TABLE public.profiles DROP CONSTRAINT profiles_role_check';
        
        -- Recreate the constraint with the correct allowed values
        EXECUTE 'ALTER TABLE public.profiles 
                ADD CONSTRAINT profiles_role_check 
                CHECK (role IN (''admin'', ''manager'', ''supervisor'', ''user''))';
        
        RAISE NOTICE 'Updated profiles_role_check constraint with correct role values';
    ELSE
        -- If constraint doesn't exist, create it
        EXECUTE 'ALTER TABLE public.profiles 
                ADD CONSTRAINT profiles_role_check 
                CHECK (role IN (''admin'', ''manager'', ''supervisor'', ''user''))';
        
        RAISE NOTICE 'Created profiles_role_check constraint with correct role values';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Error updating profiles_role_check constraint: %', SQLERRM;
END $$;
