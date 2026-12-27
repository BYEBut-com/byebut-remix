-- Verificar permisos EXECUTE en funciones SECURITY DEFINER
SELECT 
    p.proname as function_name,
    n.nspname as schema,
    p.prosecdef as is_security_definer,
    p.proconfig as search_path_config
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public' 
AND p.prosecdef = true
AND p.proname IN (
    'cleanup_activity_logs',
    'cleanup_expired_sessions', 
    'cleanup_family_challenges',
    'cleanup_relay_sessions',
    'handle_robust_new_user',
    'update_profile',
    'rls_auto_enable'
)
ORDER BY p.proname;
