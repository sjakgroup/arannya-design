-- Create audit table for role permission changes
CREATE TABLE IF NOT EXISTS public.role_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  old_permissions JSONB,
  new_permissions JSONB,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address INET,
  user_agent TEXT
);

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_role_audit_log_role_id ON public.role_audit_log(role_id);
CREATE INDEX IF NOT EXISTS idx_role_audit_log_changed_at ON public.role_audit_log(changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_role_audit_log_changed_by ON public.role_audit_log(changed_by);

-- Enable RLS on audit log table
ALTER TABLE public.role_audit_log ENABLE ROW LEVEL SECURITY;

-- Function to get the difference between two JSONB objects
CREATE OR REPLACE FUNCTION public.jsonb_diff_val(
  val1 JSONB,
  val2 JSONB
) RETURNS JSONB AS $$
DECLARE
  result JSONB := '{}'::JSONB;
  key TEXT;
  val JSONB;
  diff JSONB;
BEGIN
  -- Check for keys in val2 that are different in val1 or don't exist in val1
  FOR key, val IN SELECT * FROM jsonb_each(val2)
  LOOP
    IF val1->key IS DISTINCT FROM val2->key THEN
      diff := '{}'::JSONB;
      IF val1 ? key THEN
        diff := jsonb_build_object('old', val1->key, 'new', val2->key);
      ELSE
        diff := jsonb_build_object('new', val2->key);
      END IF;
      result := result || jsonb_build_object(key, diff);
    END IF;
  END LOOP;
  
  -- Check for keys in val1 that don't exist in val2 (deleted keys)
  FOR key, val IN SELECT * FROM jsonb_each(val1)
  LOOP
    IF NOT val2 ? key THEN
      result := result || jsonb_build_object(key, jsonb_build_object('removed', val1->key));
    END IF;
  END LOOP;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to log permission changes
CREATE OR REPLACE FUNCTION public.log_permission_change()
RETURNS TRIGGER AS $$
DECLARE
  client_ip INET;
  user_agent TEXT;
  diff JSONB;
BEGIN
  -- Only proceed if permissions actually changed
  IF OLD.permissions IS DISTINCT FROM NEW.permissions THEN
    -- Get client IP and user agent if available
    BEGIN
      client_ip := current_setting('request.headers', true)::json->>'x-forwarded-for';
      user_agent := current_setting('request.headers', true)::json->>'user-agent';
    EXCEPTION WHEN OTHERS THEN
      -- If the settings don't exist, use NULL values
      client_ip := NULL;
      user_agent := NULL;
    END;
    
    -- Calculate the diff between old and new permissions
    diff := public.jsonb_diff_val(
      COALESCE(OLD.permissions, '{}'::JSONB), 
      COALESCE(NEW.permissions, '{}'::JSONB)
    );
    
    -- Only log if there are actual changes
    IF jsonb_typeof(diff) = 'object' AND jsonb_object_keys(diff) IS NOT NULL THEN
      INSERT INTO public.role_audit_log (
        role_id, 
        old_permissions, 
        new_permissions, 
        changed_by, 
        ip_address, 
        user_agent
      ) VALUES (
        NEW.id,
        OLD.permissions,
        NEW.permissions,
        auth.uid(),
        client_ip,
        user_agent
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for logging permission changes
DROP TRIGGER IF EXISTS trg_log_permission_change ON public.roles;
CREATE TRIGGER trg_log_permission_change
AFTER UPDATE OF permissions ON public.roles
FOR EACH ROW 
WHEN (OLD.permissions IS DISTINCT FROM NEW.permissions)
EXECUTE FUNCTION public.log_permission_change();

-- Grant necessary permissions
GRANT SELECT ON public.role_audit_log TO authenticated;
GRANT INSERT ON public.role_audit_log TO authenticated;

-- Create a view for easier querying of audit logs
CREATE OR REPLACE VIEW public.role_audit_log_view AS
SELECT 
  ral.id,
  ral.role_id,
  r.name as role_name,
  u.email as changed_by_email,
  u.raw_user_meta_data->>'name' as changed_by_name,
  ral.old_permissions,
  ral.new_permissions,
  ral.changed_at,
  ral.ip_address,
  ral.user_agent,
  public.jsonb_diff_val(
    COALESCE(ral.old_permissions, '{}'::JSONB), 
    COALESCE(ral.new_permissions, '{}'::JSONB)
  ) as changes
FROM 
  public.role_audit_log ral
  LEFT JOIN public.roles r ON ral.role_id = r.id
  LEFT JOIN auth.users u ON ral.changed_by = u.id
ORDER BY 
  ral.changed_at DESC;

-- Grant permissions on the view
GRANT SELECT ON public.role_audit_log_view TO authenticated;
