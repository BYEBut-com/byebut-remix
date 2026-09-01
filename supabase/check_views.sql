-- Verificar vistas existentes y su definición
SELECT 
    schemaname,
    viewname,
    definition
FROM pg_views 
WHERE schemaname = 'public' 
AND viewname IN ('devices', 'child_devices', 'smart_tv_devices')
ORDER BY viewname;
