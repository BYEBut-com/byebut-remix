-- ============================================================================
-- Verification Script for Task 1.2: devices_unified extensions
-- ============================================================================
-- This script verifies that the migration was applied correctly.
-- Run this in Supabase SQL Editor after applying the migration.

-- Check if new columns exist
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'devices_unified'
  AND column_name IN ('account_id', 'assigned_member_id')
ORDER BY ordinal_position;

-- Expected output:
-- column_name           | data_type | is_nullable | column_default
-- ----------------------+-----------+-------------+----------------
-- account_id            | uuid      | YES         | NULL
-- assigned_member_id    | uuid      | YES         | NULL

-- Check if indexes were created
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'devices_unified'
  AND indexname LIKE '%account%' OR indexname LIKE '%member%'
ORDER BY indexname;

-- Expected output should include:
-- idx_devices_unified_account
-- idx_devices_unified_assigned_member
-- idx_devices_unified_account_status

-- Verify table structure with new columns
SELECT * FROM devices_unified LIMIT 1;

-- Expected: Query should succeed and show account_id and assigned_member_id columns
-- Both columns should be NULL for existing devices (if any)

-- ============================================================================
-- END OF VERIFICATION
-- ============================================================================
