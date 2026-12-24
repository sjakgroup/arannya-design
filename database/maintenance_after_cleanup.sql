-- Database Maintenance Script (Run After Table Cleanup)
-- This script should be run SEPARATELY from the table removal script
-- VACUUM and ANALYZE cannot run inside a transaction block

-- ==========================================
-- POST-CLEANUP MAINTENANCE
-- ==========================================

-- Update table statistics for better query planning
ANALYZE;

-- Reclaim storage occupied by dead tuples
-- Note: This may take time on large tables
VACUUM;

-- Update statistics and reclaim space in one command
-- Alternative to running separately:
-- VACUUM ANALYZE;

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
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size,
    pg_total_relation_size(schemaname||'.'||tablename) as size_bytes
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- Check database size
SELECT pg_size_pretty(pg_database_size(current_database())) as database_size;

-- ==========================================
-- PERFORMANCE CHECKS
-- ==========================================

-- Check for any remaining bloat or unused space
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as total_size,
    pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) as table_size,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename) - pg_relation_size(schemaname||'.'||tablename)) as index_size
FROM pg_tables 
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- ==========================================
-- USAGE NOTES
-- ==========================================

/*
RUN INSTRUCTIONS:
1. First run the remove_unused_tables.sql script
2. Then run this maintenance script separately
3. Do NOT run both scripts together in one transaction

TIMING:
- Run during low-traffic periods
- VACUUM can lock tables and affect performance
- ANALYZE is lightweight and safe to run anytime

FREQUENCY:
- ANALYZE: Can run daily or after major data changes
- VACUUM: Run weekly or as needed based on database activity

MONITORING:
- Monitor query performance after cleanup
- Check for any missing table references in application logs
- Verify database size reduction

LAST MODIFIED: 2025-01-09
PURPOSE: Database maintenance after table cleanup
*/
