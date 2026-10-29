-- 049_check_xp_transactions_structure.sql
-- Verificar estructura de xp_transactions

SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'xp_transactions'
ORDER BY ordinal_position;
