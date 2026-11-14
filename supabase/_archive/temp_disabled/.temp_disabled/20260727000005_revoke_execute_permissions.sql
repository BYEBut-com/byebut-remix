-- ============================================================================
-- MIGRACIÓN: Revocar permisos EXECUTE directos (sin IF EXISTS)
-- Fecha: 2026-07-27
-- Propósito:
--   Revocar permisos EXECUTE en funciones SECURITY DEFINER de roles públicos
--   Esta migración asume que las funciones ya existen
-- ============================================================================

-- Revocar permisos en handle_robust_new_user
REVOKE EXECUTE ON FUNCTION public.handle_robust_new_user() FROM anon, authenticated;

-- Revocar permisos en update_profile
REVOKE EXECUTE ON FUNCTION public.update_profile(uuid, text, text) FROM anon, authenticated;

-- Revocar permisos en funciones de retención de datos
REVOKE EXECUTE ON FUNCTION public.cleanup_relay_sessions() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_activity_logs() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_family_challenges() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_expired_sessions() FROM anon, authenticated;

-- Revocar permisos en rls_auto_enable si existe
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated;
