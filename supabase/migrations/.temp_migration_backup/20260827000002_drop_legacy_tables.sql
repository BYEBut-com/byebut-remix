-- ByeBut Migration: Drop Legacy Device Tables & Create Compatibility Views
-- Created: 2026-08-27
-- Updated: 2026-08-29
-- Purpose: Remove deprecated base device tables (devices, child_devices, smart_tv_devices)
--          All data is consolidated in devices_unified.
--          Compatibility views are created over devices_unified to support legacy queries safely.

BEGIN;

-- ============================================================================
-- 1. Preserve Foreign Keys Before Dropping Tables
-- ============================================================================
-- Before dropping devices table, we need to temporarily drop any FKs that reference it
-- We'll recreate them after creating the views

-- Drop FK from verification_codes if it exists
ALTER TABLE IF EXISTS public.verification_codes
DROP CONSTRAINT IF EXISTS verification_codes_device_id_fkey;

-- Drop other potential FKs to devices table
ALTER TABLE IF EXISTS public.device_commands
DROP CONSTRAINT IF EXISTS device_commands_device_id_fkey;

ALTER TABLE IF EXISTS public.deletion_requests
DROP CONSTRAINT IF EXISTS deletion_requests_device_id_fkey;

ALTER TABLE IF EXISTS public.malware_scan_logs
DROP CONSTRAINT IF EXISTS malware_scan_logs_device_id_fkey;

-- ============================================================================
-- 2. Drop Legacy Physical Tables (now safe without CASCADE)
-- ============================================================================
DROP TABLE IF EXISTS public.devices;
DROP TABLE IF EXISTS public.child_devices;
DROP TABLE IF EXISTS public.smart_tv_devices;

-- ============================================================================
-- 2. Create PostgreSQL Compatibility Views over devices_unified
-- ============================================================================

-- View: public.devices (Legacy generic devices view)
CREATE OR REPLACE VIEW public.devices AS
SELECT
    id,
    device_id,
    device_name AS name,
    device_type AS platform,
    owner_id AS user_id,
    organization_id,
    status,
    storage_mode,
    metadata,
    agent_version,
    os_info,
    hardware_info,
    last_heartbeat,
    created_at,
    updated_at
FROM public.devices_unified;

-- View: public.child_devices (Legacy parental control view)
CREATE OR REPLACE VIEW public.child_devices AS
SELECT
    id,
    device_id,
    device_name,
    device_type,
    owner_id AS parent_user_id,
    child_profile_id,
    organization_id,
    status,
    storage_mode,
    metadata,
    agent_version,
    os_info,
    hardware_info,
    last_heartbeat,
    created_at,
    updated_at
FROM public.devices_unified;

-- View: public.smart_tv_devices (Legacy Smart TV view)
CREATE OR REPLACE VIEW public.smart_tv_devices AS
SELECT
    id,
    device_id,
    device_name,
    device_type,
    owner_id AS user_id,
    organization_id,
    status,
    storage_mode,
    metadata,
    agent_version,
    os_info,
    hardware_info,
    last_heartbeat,
    created_at,
    updated_at
FROM public.devices_unified
WHERE device_type = 'tv';

-- ============================================================================
-- 3. Verification Function: verify_legacy_tables_dropped
-- ============================================================================
CREATE OR REPLACE FUNCTION public.verify_legacy_tables_dropped()
RETURNS TABLE (
    legacy_table_count BIGINT,
    is_clean BOOLEAN,
    remaining_tables TEXT[]
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_count BIGINT;
    v_tables TEXT[];
BEGIN
    SELECT 
        COUNT(*),
        COALESCE(array_agg(table_name::TEXT), ARRAY[]::TEXT[])
    INTO v_count, v_tables
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      AND table_name IN ('devices', 'child_devices', 'smart_tv_devices');

    RETURN QUERY SELECT 
        v_count,
        (v_count = 0),
        v_tables;
END;
$$;

-- Grant execution to authenticated & service_role
GRANT EXECUTE ON FUNCTION public.verify_legacy_tables_dropped() TO authenticated, service_role;

-- ============================================================================
-- Commit
-- ============================================================================
COMMIT;

-- ============================================================================
-- NOTE: Foreign Key Restoration
-- ============================================================================
-- Foreign keys that referenced devices(id) have been dropped above.
-- These must be recreated to point to devices_unified(id) in a separate migration:
-- - verification_codes.device_id_fkey
-- - device_commands.device_id_fkey (if exists)
-- - deletion_requests.device_id_fkey (if exists)
-- - malware_scan_logs.device_id_fkey (if exists)
--
-- See: 20260901000001_fix_verification_codes_fk.sql for FK restoration
