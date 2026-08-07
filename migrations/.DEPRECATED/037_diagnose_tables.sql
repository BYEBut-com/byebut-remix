-- 037_diagnose_tables.sql
-- Diagnóstico de la estructura actual de las tablas

SELECT 
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name IN ('organizations', 'organization_members', 'organization_metrics', 'esg_reports')
ORDER BY table_name, ordinal_position;
