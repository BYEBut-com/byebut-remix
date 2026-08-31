-- ByeBut Migration: Drop Legacy Device Tables & Create Compatibility Views
-- Created: 2026-08-27
-- Updated: 2026-08-29
-- Purpose: Remove deprecated base device tables (devices, child_devices, smart_tv_devices)
--          All data is consolidated in devices_unified.
--          Compatibility views are created over devices_unified to support legacy queries safely.

BEGIN;

-- ============================================================================
-- 1. Drop Legacy Physical Tables
-- ============================================================================
DROP TABLE IF EXISTS public.devices CASCADE;
DROP TABLE IF EXISTS public.child_devices CASCADE;
DROP TABLE IF EXISTS public.smart_tv_devices CASCADE;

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
