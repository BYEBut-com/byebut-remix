-- ByeBut Migration: Drop Legacy Device Tables
-- Created: 2026-08-27
-- Purpose: Remove deprecated device tables (devices, child_devices, smart_tv_devices)
--          All data is now consolidated in devices_unified
-- 
-- IMPORTANT:
-- - This migration drops legacy tables with CASCADE
-- - All references should now point to devices_unified
-- - RLS is enforced on devices_unified
-- - Run only after verifying NO remaining references to old tables

BEGIN;

-- ============================================================================
-- Safety Check: Ensure devices_unified has data (optional, but recommended)
-- ============================================================================
-- Uncomment to add a pre-check that prevents accidental drops
-- DO $$
-- BEGIN
--   IF NOT EXISTS (SELECT 1 FROM devices_unified LIMIT 1) THEN
--     RAISE EXCEPTION 'devices_unified is empty! Migration blocked. Restore from backup and verify migration.';
--   END IF;
-- END $$;

-- ============================================================================
-- Drop Legacy Tables
-- ============================================================================

-- 1. Drop devices table (primary device table, replaced by devices_unified)
-- CASCADE ensures all dependent objects (FKs, triggers, etc.) are dropped
DROP TABLE IF EXISTS public.devices CASCADE;
DROP TABLE IF EXISTS public.child_devices CASCADE;
DROP TABLE IF EXISTS public.smart_tv_devices CASCADE;

-- ============================================================================
-- Verification Query (Run after migration to confirm)
-- ============================================================================
-- SELECT * FROM information_schema.tables 
-- WHERE table_schema = 'public' 
--   AND table_name IN ('devices', 'child_devices', 'smart_tv_devices', 'devices_unified');

-- ============================================================================
-- Notes
-- ============================================================================
-- After this migration runs successfully:
--
-- 1. All device queries should use devices_unified
-- 2. Update any hardcoded table references:
--    - Old: SELECT * FROM devices
--    - New: SELECT * FROM devices_unified
--
-- 3. RLS is enabled on devices_unified:
--    - Users can only see their own devices (owner_id)
--    - Service role can bypass RLS
--
-- 4. Indexes are pre-created in devices_unified schema
--
-- 5. If you need to rollback:
--    - Restore from backup
--    - This migration has CASCADE drops, so the old tables are gone

-- ============================================================================
-- Commit
-- ============================================================================
COMMIT;
