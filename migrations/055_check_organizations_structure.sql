-- 055_check_organizations_structure.sql
-- Verificar estructura de tabla organizations

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'organizations'
ORDER BY ordinal_position;
