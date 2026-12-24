-- Preserve existing authenticated behavior while preventing anonymous access.
-- Tenant and company boundary policies continue to constrain authenticated users.
ALTER POLICY "Admin delete companies" ON public.companies TO authenticated;
ALTER POLICY "Admin insert companies" ON public.companies TO authenticated;
ALTER POLICY "Admin update companies" ON public.companies TO authenticated;
ALTER POLICY "Public read access to companies" ON public.companies TO authenticated;

ALTER POLICY "Enable delete for all users" ON public.customers TO authenticated;
ALTER POLICY "Enable insert for all users" ON public.customers TO authenticated;
ALTER POLICY "Enable read access for all users" ON public.customers TO authenticated;
ALTER POLICY "Enable update for all users" ON public.customers TO authenticated;

ALTER POLICY "Users can delete departments" ON public.departments TO authenticated;
ALTER POLICY "Users can insert departments" ON public.departments TO authenticated;
ALTER POLICY "Users can update departments" ON public.departments TO authenticated;
ALTER POLICY "Users can view departments" ON public.departments TO authenticated;

ALTER POLICY "Users can delete fabric base groups" ON public.fabric_base_groups TO authenticated;
ALTER POLICY "Users can insert fabric base groups" ON public.fabric_base_groups TO authenticated;
ALTER POLICY "Users can update fabric base groups" ON public.fabric_base_groups TO authenticated;
ALTER POLICY "Users can view fabric base groups" ON public.fabric_base_groups TO authenticated;

ALTER POLICY "Users can delete fabric items" ON public.fabric_items TO authenticated;
ALTER POLICY "Users can insert fabric items" ON public.fabric_items TO authenticated;
ALTER POLICY "Users can update fabric items" ON public.fabric_items TO authenticated;
ALTER POLICY "Users can view fabric items" ON public.fabric_items TO authenticated;

ALTER POLICY "Admin delete factories" ON public.factories TO authenticated;
ALTER POLICY "Admin insert factories" ON public.factories TO authenticated;
ALTER POLICY "Admin update factories" ON public.factories TO authenticated;
ALTER POLICY "Public read access to factories" ON public.factories TO authenticated;

ALTER POLICY "Users can delete process calculation preview" ON public.process_calculation_preview TO authenticated;
ALTER POLICY "Users can insert process calculation preview" ON public.process_calculation_preview TO authenticated;
ALTER POLICY "Users can update process calculation preview" ON public.process_calculation_preview TO authenticated;
ALTER POLICY "Users can view process calculation preview" ON public.process_calculation_preview TO authenticated;

ALTER POLICY "Admin can insert profiles" ON public.profiles TO authenticated;
ALTER POLICY "Admin can update profiles" ON public.profiles TO authenticated;
ALTER POLICY "Admin can view all profiles" ON public.profiles TO authenticated;

ALTER POLICY "Users can insert purchase orders for their company" ON public.purchase_orders TO authenticated;
ALTER POLICY "Users can update purchase orders for their company" ON public.purchase_orders TO authenticated;
ALTER POLICY "Users can view purchase orders for their company" ON public.purchase_orders TO authenticated;

ALTER POLICY "Admin can manage all style orders" ON public.style_orders TO authenticated;

ALTER POLICY "Users can delete vendors" ON public.vendors TO authenticated;
ALTER POLICY "Users can insert vendors" ON public.vendors TO authenticated;
ALTER POLICY "Users can update vendors" ON public.vendors TO authenticated;
ALTER POLICY "Users can view vendors" ON public.vendors TO authenticated;
