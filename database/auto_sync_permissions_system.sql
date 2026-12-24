-- AUTO SYNC ROLES & PERMISSIONS SYSTEM
-- Complete database schema for ERO Admin style permissions

-- 1. Screens Mapping Table (Auto-sync with all tabs)
CREATE TABLE IF NOT EXISTS screens (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    screen_key VARCHAR(100) UNIQUE NOT NULL,
    screen_name VARCHAR(200) NOT NULL,
    category VARCHAR(50) NOT NULL, -- Masters, Settings, User Management, T&A Tracking, Finance, Orders, Reports
    icon VARCHAR(50), -- Font Awesome icon class
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Permissions Table (Auto-generated for each screen)
CREATE TABLE IF NOT EXISTS permissions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    screen_key VARCHAR(100) NOT NULL REFERENCES screens(screen_key),
    action VARCHAR(20) NOT NULL, -- view, create, edit, delete
    permission_name VARCHAR(200) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(screen_key, action)
);

-- 3. Roles Table
CREATE TABLE IF NOT EXISTS roles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Role Permissions Junction Table
CREATE TABLE IF NOT EXISTS role_permissions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(role_id, permission_id)
);

-- 5. Insert all current screens from Masters and Settings
INSERT INTO screens (screen_key, screen_name, category, icon, sort_order) VALUES
-- Masters Category
('machine_list', 'Machine List', 'Masters', 'fas fa-cogs', 1),
('factory_recruitment', 'Factory Recruitment', 'Masters', 'fas fa-industry', 2),
('source_pay', 'Source Pay', 'Masters', 'fas fa-money-bill-wave', 3),
('grades', 'Grades', 'Masters', 'fas fa-layer-group', 4),
('tailor_categories', 'Tailor Categories', 'Masters', 'fas fa-cut', 5),
('company_machines', 'Company Machines', 'Masters', 'fas fa-tools', 6),
('departments', 'Departments', 'Masters', 'fas fa-building', 7),
('system_roles', 'System Roles', 'Masters', 'fas fa-user-shield', 8),
('dept_system_roles', 'Department System Roles', 'Masters', 'fas fa-users-cog', 9),

-- Settings Category  
('company', 'Company', 'Settings', 'fas fa-building', 1),
('user_profile', 'User Profile', 'Settings', 'fas fa-user', 2),
('factories', 'Factories', 'Settings', 'fas fa-industry', 3),
('email', 'Email', 'Settings', 'fas fa-envelope', 4),
('integrations', 'Integrations', 'Settings', 'fas fa-plug', 5),
('tv_display', 'TV Display', 'Settings', 'fas fa-tv', 6),
('attendance', 'Attendance', 'Settings', 'fas fa-clock', 7),

-- User Management Category
('users', 'Users', 'User Management', 'fas fa-users', 1),
('roles_permissions', 'Roles & Permissions', 'User Management', 'fas fa-shield-alt', 2)

ON CONFLICT (screen_key) DO NOTHING;

-- 6. Auto-generate permissions for all screens (View, Create, Edit, Delete)
CREATE OR REPLACE FUNCTION auto_generate_permissions()
RETURNS void AS $$
DECLARE
    screen_record RECORD;
    actions TEXT[] := ARRAY['view', 'create', 'edit', 'delete'];
    action_name TEXT;
BEGIN
    FOR screen_record IN SELECT screen_key, screen_name FROM screens WHERE is_active = true LOOP
        FOREACH action_name IN ARRAY actions LOOP
            INSERT INTO permissions (screen_key, action, permission_name, description)
            VALUES (
                screen_record.screen_key,
                action_name,
                CASE action_name 
                    WHEN 'view' THEN 'View ' || screen_record.screen_name
                    WHEN 'create' THEN 'Create ' || screen_record.screen_name
                    WHEN 'edit' THEN 'Edit ' || screen_record.screen_name
                    WHEN 'delete' THEN 'Delete ' || screen_record.screen_name
                END,
                CASE action_name
                    WHEN 'view' THEN 'Can view ' || screen_record.screen_name || ' screen and data'
                    WHEN 'create' THEN 'Can create new ' || screen_record.screen_name || ' records'
                    WHEN 'edit' THEN 'Can edit existing ' || screen_record.screen_name || ' records'
                    WHEN 'delete' THEN 'Can delete ' || screen_record.screen_name || ' records'
                END
            ) ON CONFLICT (screen_key, action) DO NOTHING;
        END LOOP;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- 7. Run the auto-generation function
SELECT auto_generate_permissions();

-- 8. Insert default roles
INSERT INTO roles (name, description, is_active) VALUES
('Admin', 'Full system access with all permissions', true),
('Manager', 'Can manage users and content', true),
('Supervisor', 'Can view and manage assigned sections', true),
('Employee', 'Regular employee with limited access', true),
('Guest', 'Read-only access', false)
ON CONFLICT (name) DO NOTHING;

-- 9. Function to automatically add permissions when new screen is added
CREATE OR REPLACE FUNCTION auto_add_permissions_for_new_screen()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-generate 4 permissions for the new screen
    INSERT INTO permissions (screen_key, action, permission_name, description)
    VALUES 
        (NEW.screen_key, 'view', 'View ' || NEW.screen_name, 'Can view ' || NEW.screen_name || ' screen and data'),
        (NEW.screen_key, 'create', 'Create ' || NEW.screen_name, 'Can create new ' || NEW.screen_name || ' records'),
        (NEW.screen_key, 'edit', 'Edit ' || NEW.screen_name, 'Can edit existing ' || NEW.screen_name || ' records'),
        (NEW.screen_key, 'delete', 'Delete ' || NEW.screen_name, 'Can delete ' || NEW.screen_name || ' records')
    ON CONFLICT (screen_key, action) DO NOTHING;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 10. Create trigger for auto-sync
CREATE TRIGGER trigger_auto_add_permissions
    AFTER INSERT ON screens
    FOR EACH ROW
    EXECUTE FUNCTION auto_add_permissions_for_new_screen();

-- 11. View to get all permissions grouped by category (for UI)
CREATE OR REPLACE VIEW permissions_by_category AS
SELECT 
    s.category,
    s.screen_key,
    s.screen_name,
    s.icon,
    p.action,
    p.permission_name,
    p.description,
    p.id as permission_id
FROM screens s
JOIN permissions p ON s.screen_key = p.screen_key
WHERE s.is_active = true AND p.is_active = true
ORDER BY s.sort_order, p.action;

-- 12. Verify the setup
SELECT 
    category,
    COUNT(DISTINCT screen_key) as screens,
    COUNT(*) as total_permissions
FROM permissions_by_category
GROUP BY category
ORDER BY category;
