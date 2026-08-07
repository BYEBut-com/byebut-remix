-- 050_check_xp_category_constraint.sql
-- Verificar check constraint de category en xp_transactions

SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint
WHERE conrelid = 'xp_transactions'::regclass
AND contype = 'c';
