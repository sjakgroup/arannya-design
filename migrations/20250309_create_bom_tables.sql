-- Migration: Create BOM Tables
-- Date: 2025-03-09
-- Description: Creates tables for Bill of Materials (BOM) management

-- Drop existing tables if they exist (for clean migration)
DROP TABLE IF EXISTS public.bom_items CASCADE;
DROP TABLE IF EXISTS public.bom_materials CASCADE;
DROP TABLE IF EXISTS public.bom_processes CASCADE;

-- Main BOM Items table (common fields for both material and process)
CREATE TABLE IF NOT EXISTS public.bom_items (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    bom_type VARCHAR(20) NOT NULL CHECK (bom_type IN ('material', 'process')),
    item_name VARCHAR(255) NOT NULL,
    style_order_id UUID REFERENCES style_orders(id),
    company_id UUID NOT NULL,
    factory_id UUID REFERENCES factories(id),
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'pending', 'completed')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    is_active BOOLEAN DEFAULT true
);

-- Materials table (extends bom_items for material-specific fields)
CREATE TABLE IF NOT EXISTS public.bom_materials (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    bom_item_id UUID REFERENCES bom_items(id) ON DELETE CASCADE,
    
    -- Material Specifications
    material_type VARCHAR(255),
    color VARCHAR(100),
    size_specification VARCHAR(100),
    quality_grade VARCHAR(50),
    
    -- Supplier Information
    supplier_name VARCHAR(255),
    supplier_code VARCHAR(100),
    
    -- Quantity & Cost
    quantity_required DECIMAL(10,3),
    unit VARCHAR(50) DEFAULT 'meters',
    cost_per_unit DECIMAL(10,2),
    total_cost DECIMAL(12,2),
    
    -- Additional Details
    hsn_code VARCHAR(50),
    gst_rate DECIMAL(5,2) DEFAULT 18.00,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Processes table (extends bom_items for process-specific fields)
CREATE TABLE IF NOT EXISTS public.bom_processes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    bom_item_id UUID REFERENCES bom_items(id) ON DELETE CASCADE,
    
    -- Process Details
    process_type VARCHAR(100) CHECK (process_type IN ('cutting', 'stitching', 'washing', 'printing', 'embroidery', 'finishing', 'quality_check', 'packaging')),
    processor_vendor VARCHAR(255),
    process_instructions TEXT,
    
    -- Output Requirements
    output_fabric VARCHAR(255),
    fabric_base_group VARCHAR(100),
    fabric_variant VARCHAR(100),
    final_output_code VARCHAR(100),
    costing_consumption_per_pc DECIMAL(10,3), -- meters/piece
    final_consumption_per_pc DECIMAL(10,3), -- meters/piece
    final_cuttable_width DECIMAL(8,2),
    
    -- Process Loss & Input Calculation
    process_loss_percentage DECIMAL(5,2) DEFAULT 5.00,
    input_fabric VARCHAR(255),
    input_quantity DECIMAL(10,3), -- meters (auto-calculated)
    
    -- Process Rate & Cost
    process_rate_per_meter DECIMAL(10,2), -- ₹/meter
    total_process_cost DECIMAL(12,2),
    
    -- Process Status
    process_status VARCHAR(50) DEFAULT 'pending' CHECK (process_status IN ('pending', 'in_progress', 'completed', 'on_hold')),
    expected_completion_date DATE,
    actual_completion_date DATE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_bom_items_company_id ON bom_items(company_id);
CREATE INDEX idx_bom_items_style_order_id ON bom_items(style_order_id);
CREATE INDEX idx_bom_items_bom_type ON bom_items(bom_type);
CREATE INDEX idx_bom_items_is_active ON bom_items(is_active);
CREATE INDEX idx_bom_items_factory_id ON bom_items(factory_id);

CREATE INDEX idx_bom_materials_bom_item_id ON bom_materials(bom_item_id);
CREATE INDEX idx_bom_materials_supplier_name ON bom_materials(supplier_name);
CREATE INDEX idx_bom_materials_material_type ON bom_materials(material_type);

CREATE INDEX idx_bom_processes_bom_item_id ON bom_processes(bom_item_id);
CREATE INDEX idx_bom_processes_process_type ON bom_processes(process_type);
CREATE INDEX idx_bom_processes_processor_vendor ON bom_processes(processor_vendor);
CREATE INDEX idx_bom_processes_process_status ON bom_processes(process_status);

-- Enable Row Level Security (RLS)
ALTER TABLE public.bom_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bom_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bom_processes ENABLE ROW LEVEL SECURITY;

-- RLS Policies for bom_items
CREATE POLICY "Users can view BOM items from their company" ON public.bom_items
    FOR SELECT USING (company_id IN (
        SELECT company_id FROM auth.users WHERE id = auth.uid()
    ));

CREATE POLICY "Users can insert BOM items for their company" ON public.bom_items
    FOR INSERT WITH CHECK (company_id IN (
        SELECT company_id FROM auth.users WHERE id = auth.uid()
    ));

CREATE POLICY "Users can update BOM items from their company" ON public.bom_items
    FOR UPDATE USING (company_id IN (
        SELECT company_id FROM auth.users WHERE id = auth.uid()
    ));

CREATE POLICY "Users can delete BOM items from their company" ON public.bom_items
    FOR DELETE USING (company_id IN (
        SELECT company_id FROM auth.users WHERE id = auth.uid()
    ));

-- RLS Policies for bom_materials (inherits from bom_items)
CREATE POLICY "Users can manage BOM materials through parent BOM items" ON public.bom_materials
    FOR ALL USING (EXISTS (
        SELECT 1 FROM public.bom_items 
        WHERE bom_items.id = bom_materials.bom_item_id 
        AND bom_items.company_id IN (
            SELECT company_id FROM auth.users WHERE id = auth.uid()
        )
    ));

-- RLS Policies for bom_processes (inherits from bom_items)
CREATE POLICY "Users can manage BOM processes through parent BOM items" ON public.bom_processes
    FOR ALL USING (EXISTS (
        SELECT 1 FROM public.bom_items 
        WHERE bom_items.id = bom_processes.bom_item_id 
        AND bom_items.company_id IN (
            SELECT company_id FROM auth.users WHERE id = auth.uid()
        )
    ));

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bom_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bom_materials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bom_processes TO authenticated;

-- Create triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_bom_items_updated_at BEFORE UPDATE ON public.bom_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bom_materials_updated_at BEFORE UPDATE ON public.bom_materials
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bom_processes_updated_at BEFORE UPDATE ON public.bom_processes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Migration completed
SELECT 'BOM tables migration completed successfully' as migration_status;
