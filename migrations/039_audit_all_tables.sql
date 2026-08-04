-- 039_audit_all_tables.sql
-- Auditoría completa de todas las tablas de la base de datos

SELECT 
    t.table_name,
    t.table_type,
    COUNT(c.column_name) as column_count
FROM information_schema.tables t
LEFT JOIN information_schema.columns c ON t.table_name = c.table_name
WHERE t.table_schema = 'public'
GROUP BY t.table_name, t.table_type
ORDER BY t.table_name;
