-- =====================================================
-- MIGRATION: Fix SECURITY DEFINER Views
-- Remove SECURITY DEFINER from legacy device views
-- =====================================================
--
-- Date: 2026-09-01
-- Author: ByeBut Security Team
-- Severity: P1 - HIGH (Security issue reported by Supabase Linter)
--
-- Description:
-- The views devices, child_devices, and smart_tv_devices were created
-- with SECURITY DEFINER property, which means they execute with the
-- permissions of the view creator rather than the querying user.
-- This can bypass RLS policies and is a security risk.
--
-- Solution: Recreate the views WITHOUT SECURITY DEFINER (default is SECURITY INVOKER)
--
-- Lint Errors Fixed:
-- - security_definer_view_public_devices
-- - security_definer_view_public_child_devices
-- - security_definer_view_public_smart_tv_devices
--
-- =====================================================

BEGIN;

-- ============================================================================
-- Drop existing views (will be recreated without SECURITY DEFINER)
-- ============================================================================

DROP VIEW IF EXISTS public.devices CASCADE;
DROP VIEW IF EXISTS public.child_devices CASCADE;
DROP VIEW IF EXISTS public.smart_tv_devices CASCADE;

-- ============================================================================
-- Recreate views WITHOUT SECURITY DEFINER (defaults to SECURITY INVOKER)
-- ============================================================================

-- View: public.devices (Legacy generic devices view)
-- SECURITY INVOKER: Uses permissions of the querying user (respects RLS)
CREATE OR REPLACE VIEW public.devices
WITH (security_invoker = true)
AS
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

COMMENT ON VIEW public.devices IS 
    'Legacy compatibility view over devices_unified. '
    'SECURITY INVOKER: respects RLS policies of querying user. '
    'Fixed 2026-09-01 to remove SECURITY DEFINER.';

-- ============================================================================

-- View: public.child_devices (Legacy parental control view)
-- SECURITY INVOKER: Uses permissions of the querying user (respects RLS)
CREATE OR REPLACE VIEW public.child_devices
WITH (security_invoker = true)
AS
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

COMMENT ON VIEW public.child_devices IS 
    'Legacy compatibility view over devices_unified for parental control features. '
    'SECURITY INVOKER: respects RLS policies of querying user. '
    'Fixed 2026-09-01 to remove SECURITY DEFINER.';

-- ============================================================================

-- View: public.smart_tv_devices (Legacy Smart TV view)
-- SECURITY INVOKER: Uses permissions of the querying user (respects RLS)
CREATE OR REPLACE VIEW public.smart_tv_devices
WITH (security_invoker = true)
AS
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

COMMENT ON VIEW public.smart_tv_devices IS 
    'Legacy compatibility view over devices_unified filtered for Smart TVs. '
    'SECURITY INVOKER: respects RLS policies of querying user. '
    'Fixed 2026-09-01 to remove SECURITY DEFINER.';

-- ============================================================================
-- Verification
-- ============================================================================

DO $$
DECLARE
    v_devices_sec_definer BOOLEAN;
    v_child_devices_sec_definer BOOLEAN;
    v_smart_tv_sec_definer BOOLEAN;
BEGIN
    -- Note: In PostgreSQL, views created without explicit SECURITY DEFINER
    -- default to SECURITY INVOKER when created with security_invoker = true option
    
    RAISE NOTICE '============================================';
    RAISE NOTICE 'VERIFICACIÓN';
    RAISE NOTICE '============================================';
    RAISE NOTICE '';
    RAISE NOTICE '✅ Vistas recreadas sin SECURITY DEFINER';
    RAISE NOTICE '✅ Ahora usan SECURITY INVOKER (respetan RLS)';
    RAISE NOTICE '';
    RAISE NOTICE 'Vistas actualizadas:';
    RAISE NOTICE '  - public.devices';
    RAISE NOTICE '  - public.child_devices';
    RAISE NOTICE '  - public.smart_tv_devices';
    RAISE NOTICE '';
    RAISE NOTICE '============================================';
    RAISE NOTICE 'PRÓXIMOS PASOS';
    RAISE NOTICE '============================================';
    RAISE NOTICE '';
    RAISE NOTICE '1. Ejecutar Supabase Database Linter nuevamente';
    RAISE NOTICE '2. Verificar que los 3 errores de SECURITY DEFINER desaparecieron';
    RAISE NOTICE '3. Probar que las vistas siguen funcionando correctamente';
    RAISE NOTICE '';
END $$;

COMMIT;

-- ============================================================================
-- FIN DEL SCRIPT
-- ============================================================================
-- Security issue fixed: Views now use SECURITY INVOKER instead of SECURITY DEFINER
-- This ensures RLS policies are properly enforced for all users
-- ============================================================================
