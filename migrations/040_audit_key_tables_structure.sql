-- 040_audit_key_tables_structure.sql
-- Auditoría de estructura de tablas clave

-- Tabla children
SELECT 
    'children' as table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'children'
ORDER BY ordinal_position;
