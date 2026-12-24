-- SQL Script to Remove Unused Tables from Supabase
-- WARNING: This will permanently delete tables and their data
-- Make sure to backup your database before running this script

-- ==========================================
-- STEP 1: DROP UNUSED TABLES
-- ==========================================

-- 1. factory_access table (only used in test files)
-- This appears to be a duplicate/alternative to user_factory_access
DROP TABLE IF EXISTS factory_access CASCADE;

-- 2. pg_policies table (only used for testing RLS policies)
-- This is a system catalog table and shouldn't be manually dropped
-- Commenting this out as it's a PostgreSQL system table
-- DROP TABLE IF EXISTS pg_policies CASCADE;

-- 3. Check if dept_system_roles exists and is unused
-- This table was mentioned in schema but not actively used in code
-- Only remove if you're sure it's not needed
-- DROP TABLE IF EXISTS dept_system_roles CASCADE;

-- ==========================================
-- TABLES TO KEEP (ACTIVELY USED)
-- ==========================================
-- These tables are actively referenced in the codebase and should NOT be removed:
-- - users (main user table)
-- - profiles (user profiles)
-- - companies (company data)
-- - factories (factory data)
-- - departments (department data)
-- - system_roles (system roles)
-- - roles (roles table)
-- - user_roles (user role assignments)
-- - user_factory_access (user factory permissions)
-- - user_factories (alternative user factory permissions)
-- - permissions (permission definitions)
-- - permissions_by_category (categorized permissions)
-- - screens (screen definitions)

-- ==========================================
-- CLEANUP ORPHANED DATA (Optional)
-- ==========================================

-- Clean up any orphaned records that might reference dropped tables
-- This is optional and should be run with caution

-- ==========================================
-- POST-CLEANUP MAINTENANCE (Run Separately)
-- ==========================================

-- Note: VACUUM and ANALYZE cannot run inside a transaction block
-- Run these commands separately after the transaction completes:

-- VACUUM ANALYZE;
-- ANALYZE;

-- ==========================================
-- VERIFICATION QUERIES
-- ==========================================

-- Check remaining tables
SELECT table_name, table_schema 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Check table sizes after cleanup
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- ==========================================
-- NOTES AND RECOMMENDATIONS
-- ==========================================

/*
RECOMMENDATIONS:
1. Always backup your database before running DROP statements
2. Test this script in a development environment first
3. Review the unused tables carefully before removal
4. Some tables might be used by external processes or scheduled jobs
5. Consider renaming tables first (to table_name_backup) before dropping
6. Monitor application behavior after removing tables

SAFE APPROACH:
Instead of DROP TABLE, consider:
1. RENAME TABLE table_name TO table_name_backup;
2. Test application for a period
3. If no issues occur, then DROP TABLE table_name_backup;

LAST MODIFIED: 2025-01-09
PURPOSE: Remove unused tables identified from codebase analysis
*/
