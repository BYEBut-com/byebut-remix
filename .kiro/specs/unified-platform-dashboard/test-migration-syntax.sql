-- ============================================================================
-- Syntax Test for Task 1.2 Migration
-- This file tests the SQL syntax without executing on a real database
-- ============================================================================

-- Simulate table structure before migration
CREATE TEMP TABLE IF NOT EXISTS temp_devices_unified (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT UNIQUE NOT NULL,
  device_type TEXT NOT NULL,
  device_name TEXT,
  owner_id UUID NOT NULL,
  storage_mode TEXT DEFAULT 'local',
  status TEXT DEFAULT 'offline',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Apply the migration statements
ALTER TABLE temp_devices_unified 
  ADD COLUMN IF NOT EXISTS account_id UUID;

ALTER TABLE temp_devices_unified 
  ADD COLUMN IF NOT EXISTS assigned_member_id UUID;

CREATE INDEX IF NOT EXISTS idx_temp_devices_account 
  ON temp_devices_unified(account_id) 
  WHERE account_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_temp_devices_assigned_member 
  ON temp_devices_unified(assigned_member_id) 
  WHERE assigned_member_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_temp_devices_account_status 
  ON temp_devices_unified(account_id, status) 
  WHERE account_id IS NOT NULL;

-- Verify columns exist
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'temp_devices_unified'
  AND column_name IN ('account_id', 'assigned_member_id');

-- Verify indexes exist
SELECT indexname 
FROM pg_indexes 
WHERE tablename = 'temp_devices_unified'
  AND (indexname LIKE '%account%' OR indexname LIKE '%member%');

-- Test query with new columns
SELECT id, device_id, account_id, assigned_member_id, status
FROM temp_devices_unified
WHERE account_id IS NOT NULL
LIMIT 1;

-- Cleanup
DROP TABLE temp_devices_unified;

-- ============================================================================
-- Result: If this script runs without errors, the migration syntax is valid
-- ============================================================================
