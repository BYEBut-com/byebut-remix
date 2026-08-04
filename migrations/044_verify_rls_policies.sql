-- 044_verify_rls_policies.sql
-- Verificar RLS policies en tablas core

SELECT 
    'RLS Status' as check_type,
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
AND tablename IN ('organizations', 'organization_members', 'organization_metrics', 'esg_reports', 'devices', 'children', 'profiles')
ORDER BY tablename, policyname;

-- Verificar si RLS está habilitado en tablas
SELECT 
    'RLS Enabled' as check_type,
    schemaname,
    tablename,
    rowsecurity as rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
AND tablename IN ('organizations', 'organization_members', 'organization_metrics', 'esg_reports', 'devices', 'children', 'profiles')
ORDER BY tablename;
