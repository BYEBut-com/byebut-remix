-- Verificación completa del estado de la base de datos
-- 1. Todas las tablas en public
SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename LIMIT 20;
