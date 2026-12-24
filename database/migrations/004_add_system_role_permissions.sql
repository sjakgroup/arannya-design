ALTER TABLE public.system_roles
  ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.system_roles.permissions IS
  'Screen and action permissions assigned to this role.';
