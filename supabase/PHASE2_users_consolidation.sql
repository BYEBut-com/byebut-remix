-- =============================================================================
-- FASE 2: ELIMINAR USERS_BACKUP Y CONSOLIDAR USUARIOS
-- =============================================================================
-- ⚠️ BACKUP YOUR DATABASE BEFORE RUNNING THIS!
-- =============================================================================

-- STEP 1: Verificar estado actual
\echo '=== STEP 1: Estado Actual ==='
SELECT 'users_backup' as table_name, COUNT(*) as row_count FROM users_backup
UNION ALL
SELECT 'users', COUNT(*) FROM users
UNION ALL
SELECT 'profiles', COUNT(*) FROM profiles;

-- STEP 2: Detectar datos huérfanos (antes de migración)
\echo '=== STEP 2: Datos Huérfanos Potenciales ==='

-- Devices sin owner válido
SELECT 'devices sin owner válido' as issue, COUNT(*) as count
FROM devices d
WHERE NOT EXISTS (
  SELECT 1 FROM users_backup u WHERE u.id = d.owner_id
) AND d.owner_id IS NOT NULL;

-- Children sin parent válido
SELECT 'children sin parent válido', COUNT(*)
FROM children c
WHERE NOT EXISTS (
  SELECT 1 FROM users_backup u WHERE u.id = c.parent_id
);

-- STEP 3: Migración de datos (si es necesario)
-- Esto asume que: users_backup es la "fuente de verdad" y profiles es la copia
\echo '=== STEP 3: Actualizar referencias (si users_backup tiene datos) ==='

-- 3a. Si users_backup tiene datos que NO están en profiles:
-- INSERT INTO profiles (id, email, display_name, user_type, created_at, updated_at)
-- SELECT id, email, display_name, 'family', created_at, updated_at FROM users_backup
-- WHERE id NOT IN (SELECT id FROM profiles)
-- ON CONFLICT (id) DO NOTHING;

-- STEP 4: Redirigir todas las FKs a 'users_backup' (o 'profiles' según estructura)
-- Para esta ejecución, ASUMIMOS que todo apunta a users_backup por ahora
-- En producción, elegirías profiles como tabla principal

\echo '=== STEP 4: Listar todas las FKs actuales ==='
SELECT constraint_name, table_name, column_name, foreign_table_name, foreign_column_name
FROM information_schema.key_column_usage
WHERE table_schema = 'public' AND foreign_table_name IS NOT NULL
ORDER BY table_name, column_name;

-- STEP 5: OPCIÓN A - Si users_backup está VACÍO
-- \echo '=== OPCIÓN A: Eliminar users_backup (está vacío) ==='
-- DROP TABLE IF EXISTS users_backup CASCADE;

-- STEP 6: OPCIÓN B - Si users_backup tiene datos
-- \echo '=== OPCIÓN B: Consolidar en profiles ==='
-- Esto requiere:
-- 1. Migrar datos de users_backup a profiles
-- 2. Actualizar todas las FKs para apuntar a profiles.id en lugar de users_backup.id
-- 3. LUEGO eliminar users_backup

-- Para ahora, generamos el script de migración:
-- (No lo ejecutamos automáticamente para seguridad)

\echo '=== MIGRATION SCRIPT (si users_backup tiene datos) ==='
\echo 'Ejecutar SOLO si confirmás que querés migrar:';
\echo '';
\echo 'BEGIN;';
\echo '';
\echo '-- 1. Migrar datos de users_backup a profiles';
\echo 'INSERT INTO profiles (id, email, display_name, user_type, timezone, language, is_active, created_at, updated_at)';
\echo 'SELECT ub.id, ub.email, ub.display_name, ';
\echo '  CASE WHEN EXISTS(SELECT 1 FROM children WHERE parent_id = ub.id) THEN \'family\' ELSE \'corporate\' END,';
\echo '  ub.timezone, ub.language, ub.is_active, ub.created_at, ub.updated_at';
\echo 'FROM users_backup ub';
\echo 'WHERE ub.id NOT IN (SELECT id FROM profiles)';
\echo 'ON CONFLICT (id) DO UPDATE SET';
\echo '  email = EXCLUDED.email,';
\echo '  display_name = EXCLUDED.display_name,';
\echo '  timezone = EXCLUDED.timezone,';
\echo '  language = EXCLUDED.language,';
\echo '  is_active = EXCLUDED.is_active,';
\echo '  updated_at = EXCLUDED.updated_at;';
\echo '';
\echo '-- 2. [Después agregamos FKs en FASE 3]';
\echo '';
\echo '-- 3. FINALMENTE: DROP TABLE users_backup (cuando todas las FKs estén en profiles)';
\echo 'DROP TABLE IF EXISTS users_backup CASCADE;';
\echo '';
\echo 'COMMIT;';

\echo '';
\echo '=== DECISIÓN REQUERIDA ===';
\echo 'Confirmá el estado de users_backup:';
\echo '  - Si vacío: proceder con DROP en FASE 2B';
\echo '  - Si tiene datos: ejecutar MIGRATION SCRIPT arriba en FASE 2B';
