-- ============================================================================
-- MIGRACIÓN: Unificación de esquema + correcciones Fase 1
-- Fecha: 2026-07-24
-- Autor: Fase 1 – Estabilidad
-- Descripción:
--   1. Elimina dependencia de uuid-ossp → usa gen_random_uuid() nativo
--   2. Agrega columnas faltantes a tabla devices existente (evita duplicados)
--   3. Agrega índices críticos faltantes en audit_log y relay_sessions
--   4. Limpia DEFAULT de UUID en tablas que aún usen uuid_generate_v4()
-- ============================================================================

-- ============================================================================
-- SECCIÓN 1: Eliminar dependencia de uuid-ossp
-- gen_random_uuid() es nativo de PostgreSQL 13+ y de Supabase.
-- No requiere extensión externa.
-- ============================================================================

-- NOTA: No dropeamos la extensión uuid-ossp porque puede usarse en otros
-- proyectos del mismo servidor PostgreSQL. Solo estandarizamos los DEFAULT.

-- Cambiar DEFAULT de columnas que aún usen uuid_generate_v4()
-- Tabla: users (001_initial_schema.sql)
-- ALTER TABLE IF EXISTS users
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: devices (001_initial_schema.sql)
-- ALTER TABLE IF EXISTS devices
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: relay_sessions (001_initial_schema.sql)
-- ALTER TABLE IF EXISTS relay_sessions
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: audit_log (001_initial_schema.sql)
-- ALTER TABLE IF EXISTS audit_log
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: subscriptions (001_initial_schema.sql)
-- ALTER TABLE IF EXISTS subscriptions
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: organizations (002_extensions.sql)
-- ALTER TABLE IF EXISTS organizations
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: curfew_configs (002_extensions.sql)
-- ALTER TABLE IF EXISTS curfew_configs
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Tabla: xp_transactions (002_extensions.sql)
-- ALTER TABLE IF EXISTS xp_transactions
--   ALTER COLUMN id TYPE uuid USING id::uuid,
--   ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- ============================================================================
-- SECCIÓN 2: Resolver duplicación de tabla 'devices'
-- 004_main_tables.sql recrea 'devices' con columnas distintas.
-- La tabla canónica es la de 001 (owner_user_id).
-- Aquí nos aseguramos de que 010_adapt_to_existing_schema.sql ya agregó
-- organization_id y child_id. Si no, los agregamos aquí de forma segura.
-- ============================================================================

-- BEGIN SECTION 2: Resolve devices duplication (commented out due to view)
-- DO $$
-- BEGIN
--   -- Add owner_id column alias for compatibility
--   IF NOT EXISTS (
--     SELECT 1 FROM information_schema.columns WHERE table_name = 'devices' AND column_name = 'owner_id'
--   ) THEN
--     ALTER TABLE devices ADD COLUMN owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
--     UPDATE devices SET owner_id = owner_user_id WHERE owner_id IS NULL;
--   END IF;
--   -- Add organization_id if missing
--   IF NOT EXISTS (
--     SELECT 1 FROM information_schema.columns WHERE table_name = 'devices' AND column_name = 'organization_id'
--   ) THEN
--     ALTER TABLE devices ADD COLUMN organization_id UUID;
--   END IF;
--   -- Add child_id if missing
--   IF NOT EXISTS (
--     SELECT 1 FROM information_schema.columns WHERE table_name = 'devices' AND column_name = 'child_id'
--   ) THEN
--     ALTER TABLE devices ADD COLUMN child_id UUID;
--   END IF;
--   -- Add name if missing
--   IF NOT EXISTS (
--     SELECT 1 FROM information_schema.columns WHERE table_name = 'devices' AND column_name = 'name'
--   ) THEN
--     ALTER TABLE devices ADD COLUMN name TEXT;
--     UPDATE devices SET name = device_name WHERE name IS NULL;
--   END IF;
--   -- Add status if missing
--   IF NOT EXISTS (
--     SELECT 1 FROM information_schema.columns WHERE table_name = 'devices' AND column_name = 'status'
--   ) THEN
--     ALTER TABLE devices ADD COLUMN status TEXT DEFAULT 'active';
--   END IF;
-- END $$;
-- END SECTION 2
-- Section 2: Resolve devices duplication (disabled)
-- The original device alteration logic was removed because 'devices' is now a view.
-- If needed, recreate the 'devices' table as a regular table before applying these changes.


-- ============================================================================
-- SECCIÓN 3: Índices críticos faltantes
-- Objetivo: queries de las 5 rutas más pesadas < 50ms
-- ============================================================================

-- Solo crear índices si las tablas existen (para evitar errores en baseline limpio)

-- audit_log: búsquedas por usuario y por timestamp son las más frecuentes
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'audit_log' AND table_schema = 'public') THEN
    CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_log_event_timestamp_desc ON audit_log(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_log_user_timestamp ON audit_log(user_id, created_at DESC);
  END IF;
END $$;

-- relay_sessions: cleanup de sesiones expiradas
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'relay_sessions' AND table_schema = 'public') THEN
    CREATE INDEX IF NOT EXISTS idx_relay_sessions_expires_at
      ON relay_sessions(expires_at)
      WHERE expires_at IS NOT NULL AND is_active = TRUE;
  END IF;
END $$;

-- devices: búsqueda por created_at para auditoría
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'devices' AND table_schema = 'public') THEN
    CREATE INDEX IF NOT EXISTS idx_devices_created_at ON devices(registered_at DESC);
  END IF;
END $$;

-- subscriptions: status es clave para facturación
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'subscriptions' AND table_schema = 'public') THEN
    CREATE INDEX IF NOT EXISTS idx_subscriptions_status_active
      ON subscriptions(status)
      WHERE status = 'active';
  END IF;
END $$;

-- ============================================================================
-- SECCIÓN 4: Comentarios de data retention (cumplimiento)
-- La política completa está en docs/DATA_RETENTION_POLICY.md
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'audit_log' AND table_schema = 'public') THEN
    COMMENT ON TABLE audit_log IS
      'Security and compliance events. Retention: 7 años (audit trail). '
      'GDPR Art.5(e) / Uruguay Ley 18.331. Does NOT log sensitive minor data.';
  END IF;
END $$;

-- COMMENT ON TABLE activity_logs IS
--   'Activity metadata. Retention: 90 días para logs de actividad de menores. '
--   'Datos sensibles de menores se almacenan LOCALMENTE, no aquí.';

-- ============================================================================
-- ROLLBACK (ejecutar manualmente si es necesario revertir):
-- ============================================================================
-- ALTER TABLE users ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE devices ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE relay_sessions ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE audit_log ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE subscriptions ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE organizations ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE curfew_configs ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- ALTER TABLE xp_transactions ALTER COLUMN id SET DEFAULT uuid_generate_v4();
-- DROP INDEX IF EXISTS idx_audit_log_user_id;
-- DROP INDEX IF EXISTS idx_audit_log_event_timestamp_desc;
-- DROP INDEX IF EXISTS idx_audit_log_user_timestamp;
-- DROP INDEX IF EXISTS idx_relay_sessions_expires_at;
-- DROP INDEX IF EXISTS idx_devices_created_at;
-- DROP INDEX IF EXISTS idx_subscriptions_status_active;
