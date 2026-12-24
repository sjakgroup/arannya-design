-- Create size_groups table
-- First ensure factories table exists
CREATE TABLE IF NOT EXISTS public.factories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    location TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    phone TEXT,
    email TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Create size_groups table
CREATE TABLE IF NOT EXISTS public.size_groups (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    sizes TEXT[] NOT NULL, -- Array of sizes
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    factory_id UUID REFERENCES public.factories(id) ON DELETE CASCADE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_active BOOLEAN DEFAULT true,
    
    -- Ensure unique name within company/factory
    UNIQUE(name, company_id, factory_id)
);

-- Add indexes for better performance
CREATE INDEX idx_size_groups_company_id ON public.size_groups(company_id);
CREATE INDEX idx_size_groups_factory_id ON public.size_groups(factory_id);
CREATE INDEX idx_size_groups_created_by ON public.size_groups(created_by);
CREATE INDEX idx_size_groups_active ON public.size_groups(is_active);

-- Enable RLS
ALTER TABLE public.size_groups ENABLE ROW LEVEL SECURITY;

-- RLS Policies for size_groups
-- 1. Users can read size groups from their company/factory
CREATE POLICY "Users can view size groups from their company/factory" ON public.size_groups
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM public.users 
            WHERE id = auth.uid()
        ) OR 
        factory_id IN (
            SELECT factory_id FROM public.user_factories 
            WHERE user_id = auth.uid()
        )
    );

-- 2. Users can insert size groups for their company/factory
CREATE POLICY "Users can insert size groups for their company/factory" ON public.size_groups
    FOR INSERT WITH CHECK (
        created_by = auth.uid() AND (
            company_id IN (
                SELECT company_id FROM public.users 
                WHERE id = auth.uid()
            ) OR 
            factory_id IN (
                SELECT factory_id FROM public.user_factories 
                WHERE user_id = auth.uid()
            )
        )
    );

-- 3. Users can update size groups they created or have access to
CREATE POLICY "Users can update size groups they created" ON public.size_groups
    FOR UPDATE USING (
        created_by = auth.uid() OR
        (company_id IN (
            SELECT company_id FROM public.users 
            WHERE id = auth.uid() AND role = 'admin'
        ) OR 
        factory_id IN (
            SELECT factory_id FROM public.user_factories 
            WHERE user_id = auth.uid() AND access_level = 'admin'
        ))
    );

-- 4. Users can delete size groups they created or have admin access to
CREATE POLICY "Users can delete size groups they created" ON public.size_groups
    FOR DELETE USING (
        created_by = auth.uid() OR
        (company_id IN (
            SELECT company_id FROM public.users 
            WHERE id = auth.uid() AND role = 'admin'
        ) OR 
        factory_id IN (
            SELECT factory_id FROM public.user_factories 
            WHERE user_id = auth.uid() AND access_level = 'admin'
        ))
    );

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_size_groups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update updated_at
CREATE TRIGGER update_size_groups_updated_at_trigger
    BEFORE UPDATE ON public.size_groups
    FOR EACH ROW
    EXECUTE FUNCTION update_size_groups_updated_at();

-- Insert some default size groups for demonstration
INSERT INTO public.size_groups (name, sizes, company_id, created_by) VALUES
    ('Baby (0-3M to 2-3Y)', ARRAY['0-3M', '3-6M', '6-9M', '9-12M', '12-18M', '18-24M', '2-3Y'], 
     (SELECT id FROM public.companies LIMIT 1), (SELECT id FROM auth.users LIMIT 1)),
    ('Kids (4-5Y to 12-13Y)', ARRAY['4-5Y', '5-6Y', '6-7Y', '7-8Y', '8-9Y', '9-10Y', '10-11Y', '11-12Y', '12-13Y'], 
     (SELECT id FROM public.companies LIMIT 1), (SELECT id FROM auth.users LIMIT 1)),
    ('Adult (S to XXL)', ARRAY['XS', 'S', 'M', 'L', 'XL', 'XXL'], 
     (SELECT id FROM public.companies LIMIT 1), (SELECT id FROM auth.users LIMIT 1))
ON CONFLICT (name, company_id, factory_id) DO NOTHING;
