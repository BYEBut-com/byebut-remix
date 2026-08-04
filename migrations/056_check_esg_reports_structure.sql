-- 056_check_esg_reports_structure.sql
-- Verificar estructura de tabla esg_reports

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'esg_reports'
ORDER BY ordinal_position;
