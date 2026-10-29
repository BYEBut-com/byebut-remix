-- 041_fix_users_table_duplicates.sql
-- Corregir columnas duplicadas en la tabla users
-- Esta tabla parece tener mezcla de schemas de auth.users y una tabla local users

-- Primero, verificar qué columnas están duplicadas
-- La auditoría mostró: id, email, created_at, updated_at aparecen múltiples veces

-- Crear una vista temporal para ver la estructura actual
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default,
    ordinal_position
FROM information_schema.columns
WHERE table_name = 'users'
ORDER BY ordinal_position;

-- Nota: Esta tabla parece ser una tabla local que mezcla datos de auth.users
-- Posible solución: Eliminar columnas duplicadas y mantener solo las necesarias
-- O usar exclusivamente auth.users de Supabase y eliminar esta tabla local
