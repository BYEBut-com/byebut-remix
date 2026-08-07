-- 047_check_curfew_configs_structure.sql
-- Verificar estructura de curfew_configs

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'curfew_configs'
ORDER BY ordinal_position;
