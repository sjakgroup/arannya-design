-- TEST AUTO SYNC PERMISSIONS SYSTEM
-- Run this script to verify the database setup

-- 1. Check if tables exist and have data
SELECT 'Screens Table' as table_name, COUNT(*) as record_count FROM screens
UNION ALL
SELECT 'Permissions Table', COUNT(*) FROM permissions  
UNION ALL
SELECT 'Roles Table', COUNT(*) FROM roles
UNION ALL
SELECT 'Role Permissions Table', COUNT(*) FROM role_permissions;

-- 2. Show all screens by category
SELECT 
    category,
    screen_key,
    screen_name,
    icon,
    sort_order
FROM screens 
WHERE is_active = true
ORDER BY category, sort_order;

-- 3. Show all permissions for a sample screen (Machine List)
SELECT 
    s.screen_name,
    p.action,
    p.permission_name,
    p.description
FROM permissions p
JOIN screens s ON p.screen_key = s.screen_key
WHERE s.screen_key = 'machine_list'
ORDER BY p.action;

-- 4. Show permissions grouped by category
SELECT 
    category,
    COUNT(DISTINCT screen_key) as screens,
    COUNT(*) as total_permissions
FROM permissions_by_category
GROUP BY category
ORDER BY category;

-- 5. Test the auto-generation function
SELECT auto_generate_permissions();

-- 6. Verify all screens have 4 permissions (view, create, edit, delete)
SELECT 
    s.screen_name,
    COUNT(p.action) as permission_count,
    STRING_AGG(p.action, ', ') as permissions
FROM screens s
LEFT JOIN permissions p ON s.screen_key = p.screen_key AND p.is_active = true
WHERE s.is_active = true
GROUP BY s.screen_name
ORDER BY s.screen_name;

-- 7. Show default roles
SELECT 
    name,
    description,
    is_active,
    created_at
FROM roles
ORDER BY created_at;

-- 8. Test trigger by inserting a new screen
INSERT INTO screens (screen_key, screen_name, category, icon, sort_order)
VALUES ('test_screen', 'Test Screen', 'Masters', 'fas fa-test', 999)
ON CONFLICT (screen_key) DO NOTHING;

-- 9. Verify permissions were auto-generated for test screen
SELECT 
    s.screen_name,
    p.action,
    p.permission_name
FROM screens s
JOIN permissions p ON s.screen_key = p.screen_key
WHERE s.screen_key = 'test_screen'
ORDER BY p.action;

-- 10. Clean up test data
DELETE FROM role_permissions WHERE permission_id IN (
    SELECT id FROM permissions WHERE screen_key = 'test_screen'
);
DELETE FROM permissions WHERE screen_key = 'test_screen';
DELETE FROM screens WHERE screen_key = 'test_screen';

-- 11. Final verification
SELECT 'Setup Complete!' as status, 
       (SELECT COUNT(*) FROM screens) as screens,
       (SELECT COUNT(*) FROM permissions) as permissions,
       (SELECT COUNT(*) FROM roles) as roles;
