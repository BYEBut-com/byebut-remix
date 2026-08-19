-- ============================================================================
-- ByeBut Remix - Supabase Production Setup SQL Script
-- ============================================================================
-- Ejecutar este script en Supabase SQL Editor para preparar la BD en producción
-- 
-- IMPORTANTE:
-- 1. Cambiar variables con <PLACEHOLDER> según tu configuración
-- 2. Ejecutar sección por sección
-- 3. Verificar que cada sección completa exitosamente
--
-- Tiempo estimado: 20 minutos
-- ============================================================================

-- ============================================================================
-- SECCIÓN 1: VERIFICAR ESTADO ACTUAL
-- ============================================================================
-- Ejecutar esta sección PRIMERO para diagnosticar el estado

BEGIN;

-- 1.1 Verificar tablas críticas existen
SELECT 
  schemaname,
  tablename,
  CASE 
    WHEN tablename IN ('auth', 'subscriptions', 'profiles', 'devices', 'audit_log', 'security_events')
    THEN '✅ OK'
    ELSE '⚠️ MISSING'
  END as status
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 1.2 Verificar RLS está habilitado en tablas críticas
SELECT 
  tablename,
  rowsecurity as "RLS Enabled"
FROM pg_tables
WHERE schemaname = 'public' AND tablename IN ('subscriptions', 'profiles', 'devices', 'audit_log')
ORDER BY tablename;

-- 1.3 Contar RLS policies existentes
SELECT 
  tablename,
  COUNT(*) as policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- 1.4 Verificar índices en tablas críticas
SELECT 
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public' 
  AND tablename IN ('subscriptions', 'audit_log', 'security_events')
ORDER BY tablename, indexname;

COMMIT;

-- ============================================================================
-- SECCIÓN 2: VERIFICAR Y HABILITAR RLS POLICIES
-- ============================================================================
-- Asegurar que todas las RLS policies están habilitadas

BEGIN;

-- 2.1 Habilitar RLS en tabla subscriptions (si no está habilitado)
ALTER TABLE IF EXISTS public.subscriptions ENABLE ROW LEVEL SECURITY;

-- 2.2 Verificar policies en subscriptions
-- Si alguna falta, ejecutar las siguientes líneas una por una:

-- Policy: usuarios ven solo sus propias suscripciones
CREATE POLICY IF NOT EXISTS "subscriptions_select_own"
  ON public.subscriptions FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

-- Policy: usuarios crean solo sus propias suscripciones
CREATE POLICY IF NOT EXISTS "subscriptions_insert_own"
  ON public.subscriptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: usuarios actualizan solo sus propias suscripciones
CREATE POLICY IF NOT EXISTS "subscriptions_update_own"
  ON public.subscriptions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: service role acceso total (para webhooks)
CREATE POLICY IF NOT EXISTS "subscriptions_service_role"
  ON public.subscriptions
  USING (current_setting('request.jwt.claims' ->> 'role', true) = 'service_role')
  WITH CHECK (current_setting('request.jwt.claims' ->> 'role', true) = 'service_role');

-- 2.3 Habilitar RLS en tabla profiles
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

-- Policies en profiles
CREATE POLICY IF NOT EXISTS "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY IF NOT EXISTS "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY IF NOT EXISTS "profiles_service_role"
  ON public.profiles
  USING (current_setting('request.jwt.claims' ->> 'role', true) = 'service_role');

-- 2.4 Habilitar RLS en tabla audit_log
ALTER TABLE IF EXISTS public.audit_log ENABLE ROW LEVEL SECURITY;

-- Policies en audit_log (solo lectura)
CREATE POLICY IF NOT EXISTS "audit_log_select_own"
  ON public.audit_log FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY IF NOT EXISTS "audit_log_insert_own"
  ON public.audit_log FOR INSERT
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY IF NOT EXISTS "audit_log_service_role"
  ON public.audit_log
  USING (current_setting('request.jwt.claims' ->> 'role', true) = 'service_role');

-- 2.5 Habilitar RLS en tabla security_events
ALTER TABLE IF EXISTS public.security_events ENABLE ROW LEVEL SECURITY;

-- Policies en security_events
CREATE POLICY IF NOT EXISTS "security_events_service_role"
  ON public.security_events
  USING (current_setting('request.jwt.claims' ->> 'role', true) = 'service_role');

COMMIT;

-- ============================================================================
-- SECCIÓN 3: CREAR/VERIFICAR ÍNDICES PARA PERFORMANCE
-- ============================================================================

BEGIN;

-- 3.1 Índices en subscriptions (si no existen)
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id 
  ON public.subscriptions(user_id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_status 
  ON public.subscriptions(status);

CREATE INDEX IF NOT EXISTS idx_subscriptions_mp_payment_id 
  ON public.subscriptions(mp_payment_id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_mp_preapproval_id 
  ON public.subscriptions(mp_preapproval_id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_external_reference_unique 
  ON public.subscriptions(external_reference) UNIQUE;

CREATE INDEX IF NOT EXISTS idx_subscriptions_created_at 
  ON public.subscriptions(created_at DESC);

-- 3.2 Índices en audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id 
  ON public.audit_log(user_id);

CREATE INDEX IF NOT EXISTS idx_audit_log_event_type 
  ON public.audit_log(event_type);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at 
  ON public.audit_log(created_at DESC);

-- 3.3 Índices en security_events
CREATE INDEX IF NOT EXISTS idx_security_events_event_type 
  ON public.security_events(event_type);

CREATE INDEX IF NOT EXISTS idx_security_events_created_at 
  ON public.security_events(created_at DESC);

COMMIT;

-- ============================================================================
-- SECCIÓN 4: CONFIGURAR DATA RETENTION POLICIES
-- ============================================================================
-- Limpiar datos antiguos automáticamente

BEGIN;

-- 4.1 Crear tabla de configuración si no existe
CREATE TABLE IF NOT EXISTS public.data_retention_config (
  id BIGSERIAL PRIMARY KEY,
  table_name TEXT NOT NULL UNIQUE,
  retention_days INT NOT NULL DEFAULT 365,
  enabled BOOLEAN DEFAULT true,
  last_cleanup TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4.2 Configurar políticas de retención
INSERT INTO public.data_retention_config (table_name, retention_days)
VALUES 
  ('audit_log', 730),           -- 2 años
  ('security_events', 365),     -- 1 año
  ('subscriptions', 2555)       -- 7 años (mínimo legal)
ON CONFLICT (table_name) DO NOTHING;

-- 4.3 Crear función para limpiar datos antiguos
CREATE OR REPLACE FUNCTION public.cleanup_old_data()
RETURNS TABLE (table_name TEXT, rows_deleted BIGINT) AS $$
BEGIN
  -- Limpiar audit_log
  DELETE FROM public.audit_log
  WHERE created_at < NOW() - INTERVAL '730 days';
  
  RETURN QUERY SELECT 'audit_log'::text, ROW_COUNT::BIGINT;

  -- Limpiar security_events
  DELETE FROM public.security_events
  WHERE created_at < NOW() - INTERVAL '365 days';
  
  RETURN QUERY SELECT 'security_events'::text, ROW_COUNT::BIGINT;

  UPDATE public.data_retention_config
  SET last_cleanup = NOW()
  WHERE table_name IN ('audit_log', 'security_events');
END;
$$ LANGUAGE plpgsql;

-- 4.4 Crear extensión pg_cron para scheduled tasks (si disponible)
-- Nota: Esto depende de si Supabase tiene pg_cron habilitado
-- Descomenta si tu plan de Supabase lo permite:
/*
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule('cleanup-old-data', '0 2 * * *', 'SELECT public.cleanup_old_data()');
*/

-- Alternativa: usar webhooks de Supabase o cron externo
-- Ver: scripts/cron/cleanup-data.ts

COMMIT;

-- ============================================================================
-- SECCIÓN 5: HABILITAR BACKUPS Y POINT-IN-TIME RECOVERY
-- ============================================================================
-- Nota: Esto se configura en Supabase Dashboard, no en SQL
-- Pero aquí documentamos la recomendación:

/*
PASOS EN SUPABASE DASHBOARD:
1. Ir a: Project Settings → Backups
2. Configurar:
   - Backup frequency: Daily
   - Backup retention: 30 days
3. Habilitar: Point-in-Time Recovery (PITR)
   - Permite recuperar estado de cualquier momento en las últimas 7 días

VERIFICAR BACKUPS:
1. Ir a: Project Settings → Backups
2. Ver histórico de backups completados
3. Probar restore en staging environment (opcional pero recomendado)
*/

-- ============================================================================
-- SECCIÓN 6: HABILITAR MONITORING Y ALERTAS
-- ============================================================================

BEGIN;

-- 6.1 Crear tabla para monitorear health check
CREATE TABLE IF NOT EXISTS public.service_health (
  id BIGSERIAL PRIMARY KEY,
  service_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'healthy', -- healthy, degraded, down
  last_check TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6.2 Crear índice para búsquedas rápidas
CREATE INDEX IF NOT EXISTS idx_service_health_service_name 
  ON public.service_health(service_name, last_check DESC);

-- 6.3 Función para registrar health check
CREATE OR REPLACE FUNCTION public.record_service_health(
  p_service_name TEXT,
  p_status TEXT,
  p_error_message TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS void AS $$
BEGIN
  INSERT INTO public.service_health (service_name, status, error_message, metadata)
  VALUES (p_service_name, p_status, p_error_message, p_metadata);
END;
$$ LANGUAGE plpgsql;

COMMIT;

-- ============================================================================
-- SECCIÓN 7: VERIFICACIÓN FINAL
-- ============================================================================

BEGIN;

-- 7.1 Contar políticas RLS
SELECT 
  COUNT(*) as total_rl_policies,
  COUNT(CASE WHEN schemaname = 'public' THEN 1 END) as public_policies
FROM pg_policies;

-- 7.2 Contar índices
SELECT 
  COUNT(*) as total_indexes
FROM pg_indexes
WHERE schemaname = 'public';

-- 7.3 Verificar tablas de auditoría existen
SELECT 
  COUNT(*) as audit_tables,
  CASE 
    WHEN COUNT(*) >= 2 THEN '✅ Audit infrastructure ready'
    ELSE '⚠️ Audit infrastructure incomplete'
  END as status
FROM pg_tables
WHERE schemaname = 'public' 
  AND tablename IN ('audit_log', 'security_events', 'service_health');

-- 7.4 Test: Insertar registro de test en audit_log
INSERT INTO public.audit_log (
  event_type,
  ip_address,
  user_agent,
  success,
  additional_metadata
) VALUES (
  'production_setup_test',
  '0.0.0.0',
  'Production Setup Script',
  true,
  '{"message": "Production Supabase setup successful!"}'::jsonb
);

-- 7.5 Verificar que el registro fue insertado
SELECT 
  COUNT(*) as test_records,
  MAX(created_at) as latest_test_record
FROM public.audit_log
WHERE event_type = 'production_setup_test';

COMMIT;

-- ============================================================================
-- SECCIÓN 8: CLEANUP Y OPTIMIZACIÓN
-- ============================================================================

BEGIN;

-- 8.1 Analizar tablas para optimizar queries
ANALYZE public.subscriptions;
ANALYZE public.profiles;
ANALYZE public.audit_log;
ANALYZE public.security_events;

-- 8.2 Vacuum para reclamar espacio
VACUUM public.subscriptions;
VACUUM public.profiles;
VACUUM public.audit_log;

COMMIT;

-- ============================================================================
-- RESUMEN FINAL
-- ============================================================================

/*
✅ SETUP COMPLETADO

Si toda la ejecución fue exitosa, deberías haber:

1. ✅ Verificado estado actual de RLS y políticas
2. ✅ Habilitado RLS en todas las tablas críticas
3. ✅ Creado/verificado todas las RLS policies
4. ✅ Creado índices para performance
5. ✅ Configurado data retention policies
6. ✅ Habilitado health monitoring
7. ✅ Optimizado tablas con VACUUM y ANALYZE

PRÓXIMOS PASOS EN SUPABASE DASHBOARD:

1. Project Settings → Backups
   - Frequency: Daily
   - Retention: 30 days
   - Enable PITR: ON

2. Project Settings → Email Configuration
   - Provider: SendGrid (o similar)
   - API Key: <tu-sendgrid-api-key>
   - From Email: noreply@byebut.com

3. Authentication → Email Templates
   - Verify "Confirm signup" template está configurado
   - Test enviando email de confirmación

VERIFICAR DESDE BACKEND:

Ejecutar el health check en backend:
  curl https://byebut-backend-production.railway.app/health

Debe mostrar:
  - supabase: "connected"
  - database: "healthy"
  - rls: "enabled"

MONITOREO CONTÍNUO:

Ver logs de auditoría:
  SELECT * FROM public.audit_log ORDER BY created_at DESC LIMIT 10;

Ver eventos de seguridad:
  SELECT * FROM public.security_events ORDER BY created_at DESC LIMIT 10;

Ver health check:
  SELECT * FROM public.service_health ORDER BY last_check DESC LIMIT 5;

BACKUPS:

Realizar backup manual (en Supabase Dashboard):
1. Settings → Backups
2. Click "Back up now"
3. Esperar a completar
4. Guardar timestamp para referencia

¡Supabase está listo para producción! 🚀
*/

-- ============================================================================
-- FIN DEL SCRIPT
-- ============================================================================
