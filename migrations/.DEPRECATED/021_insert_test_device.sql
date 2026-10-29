-- =====================================================
-- Verificar estructura REAL de la tabla devices
-- =====================================================

-- Mostrar TODAS las columnas de la tabla devices
SELECT column_name, data_type, is_nullable, column_default 
FROM information_schema.columns 
WHERE table_name = 'devices' 
ORDER BY ordinal_position;

-- También verificar si la tabla existe
SELECT table_name 
FROM information_schema.tables 
WHERE table_name = 'devices';
