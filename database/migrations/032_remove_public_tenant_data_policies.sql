-- Remove legacy policies that expose tenant-linked data to anonymous users.
-- Authenticated access remains governed by the existing parent-company policies.

DROP POLICY IF EXISTS "Users can delete color variants" ON public.color_variants;
DROP POLICY IF EXISTS "Users can insert color variants" ON public.color_variants;
DROP POLICY IF EXISTS "Users can update color variants" ON public.color_variants;
DROP POLICY IF EXISTS "Users can view color variants for their orders" ON public.color_variants;

DROP POLICY IF EXISTS "Public read access to user_roles" ON public.user_roles;
