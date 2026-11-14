-- Verificar que las vistas se recrearon correctamente
SELECT 
    viewname,
    'OK' as status
FROM pg_views 
WHERE schemaname = 'public' 
AND viewname IN ('devices', 'child_devices', 'smart_tv_devices')
ORDER BY viewname;
