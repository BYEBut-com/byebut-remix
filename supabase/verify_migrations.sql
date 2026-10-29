-- Verificación de migraciones aplicadas
SELECT 
    '=== VERIFICACIÓN DE MIGRACIONES ===' as status;

-- 1. Verificar trigger de DPA
SELECT 
    'DPA Trigger' as check_type,
    COUNT(*) as existe
FROM pg_trigger 
WHERE tgname = 'audit_dpa_changes';

-- 2. Verificar función de DPA audit
SELECT 
    'DPA Function' as check_type,
    COUNT(*) as existe
FROM pg_proc 
WHERE proname = 'audit_dpa_status_changes';

-- 3. Verificar constraint de verification_codes (si la tabla existe)
SELECT 
    'verification_codes FK' as check_type,
    COUNT(*) as existe
FROM information_schema.table_constraints
WHERE constraint_name = 'verification_codes_device_id_fkey'
AND table_name = 'verification_codes';

-- 4. Ver tablas críticas
SELECT 
    'Tablas Críticas' as check_type,
    tablename,
    'exists' as status
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('devices_unified', 'verification_codes', 'dpa_providers', 'audit_log')
ORDER BY tablename;
