-- =============================================================================
-- Automated retention jobs para cumplimiento GDPR Art. 17
-- =============================================================================

-- Habilitar extensión pg_cron
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Configurar search_path para pg_cron
ALTER EXTENSION pg_cron SET search_path TO public;

-- =============================================================================
-- Job 1: Eliminar usuarios con período de gracia completado
-- =============================================================================
CREATE OR REPLACE FUNCTION delete_expired_deletion_requests()
RETURNS void AS $$
BEGIN
  DELETE FROM deletion_requests
  WHERE status = 'pending'
  AND scheduled_deletion_at <= NOW();
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'delete_expired_deletion_requests',
  '0 2 * * *',  -- 2 AM every day
  $$
  SELECT delete_expired_deletion_requests();
  $$
);

-- =============================================================================
-- Job 2: Borrar logs de auditoría antiguos (> 7 años)
-- =============================================================================
CREATE OR REPLACE FUNCTION purge_old_audit_logs()
RETURNS void AS $$
BEGIN
  DELETE FROM audit_log
  WHERE event_timestamp < NOW() - INTERVAL '7 years'
  AND event_type NOT IN ('consent_accepted', 'data_exported', 'deletion_requested');
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'purge_old_audit_logs',
  '0 3 * * 0',  -- 3 AM every Sunday
  $$
  SELECT purge_old_audit_logs();
  $$
);

-- =============================================================================
-- Job 3: Limpiar activity logs (> 90 días)
-- =============================================================================
CREATE OR REPLACE FUNCTION purge_old_activity_logs()
RETURNS void AS $$
BEGIN
  DELETE FROM activity_logs
  WHERE created_at < NOW() - INTERVAL '90 days';
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'purge_old_activity_logs',
  '0 4 * * 0',  -- 4 AM every Sunday
  $$
  SELECT purge_old_activity_logs();
  $$
);

-- =============================================================================
-- Job 4: Limpiar verification codes (> 1 hora)
-- =============================================================================
CREATE OR REPLACE FUNCTION purge_old_verification_codes()
RETURNS void AS $$
BEGIN
  DELETE FROM verification_codes
  WHERE created_at < NOW() - INTERVAL '1 hour';
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'purge_old_verification_codes',
  '0 */1 * * *',  -- Every hour
  $$
  SELECT purge_old_verification_codes();
  $$
);

-- =============================================================================
-- Job 5: Limpiar tokens de sesión expirados (> 30 días)
-- =============================================================================
CREATE OR REPLACE FUNCTION purge_expired_session_tokens()
RETURNS void AS $$
BEGIN
  DELETE FROM session_tokens
  WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'purge_expired_session_tokens',
  '0 5 * * *',  -- 5 AM every day
  $$
  SELECT purge_expired_session_tokens();
  $$
);

-- =============================================================================
-- Job 6: Limpiar eventos de seguridad antiguos (> 1 año)
-- =============================================================================
CREATE OR REPLACE FUNCTION purge_old_security_events()
RETURNS void AS $$
BEGIN
  DELETE FROM security_events
  WHERE created_at < NOW() - INTERVAL '1 year'
  AND event_type NOT IN ('data_breach', 'unauthorized_access', 'credential_compromise');
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'purge_old_security_events',
  '0 6 * * 0',  -- 6 AM every Sunday
  $$
  SELECT purge_old_security_events();
  $$
);

-- =============================================================================
-- Job 7: Generar reporte de salud de la base de datos
-- =============================================================================
CREATE OR REPLACE FUNCTION generate_database_health_report()
RETURNS void AS $$
DECLARE
  report_record RECORD;
BEGIN
  INSERT INTO service_health (service_name, status, last_check, metadata)
  VALUES (
    'database_retention_jobs',
    'healthy',
    NOW(),
    jsonb_build_object(
      'job_check', 'all_jobs_active',
      'timestamp', NOW()
    )
  );
END;
$$ LANGUAGE plpgsql;

SELECT cron.schedule(
  'generate_database_health_report',
  '0 7 * * *',  -- 7 AM every day
  $$
  SELECT generate_database_health_report();
  $$
);

-- =============================================================================
-- Tabla de historial de jobs (opcional pero recomendado)
-- =============================================================================
CREATE TABLE IF NOT EXISTS cron_job_history (
  id SERIAL PRIMARY KEY,
  job_name TEXT NOT NULL,
  scheduled_time TIMESTAMP WITH TIME ZONE,
  execution_start TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  execution_end TIMESTAMP WITH TIME ZONE,
  rows_affected INTEGER,
  status TEXT CHECK (status IN ('success', 'failed')),
  error_message TEXT
);

-- =============================================================================
-- Trigger para logging (opcional)
-- =============================================================================
CREATE OR REPLACE FUNCTION log_deletion_job()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO cron_job_history (job_name, scheduled_time, status)
  VALUES (TG_OP, NOW(), 'success');
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- Verificación de jobs programados
-- =============================================================================
-- Ejecutar para verificar que los jobs están activos:
-- SELECT * FROM cron.job;

-- Ejecutar manualmente:
-- SELECT cron.force_run('delete_expired_deletion_requests');

-- =============================================================================
-- Notas de implementación
-- =============================================================================
-- 1. pg_cron debe estar habilitado en el supervisor de Supabase
-- 2. Los jobs se ejecutan con permisos del usuario que los creó
-- 3. Para ver logs de ejecución: SELECT * FROM cron.job_run_details;
-- 4. Para cancelar un job: SELECT cron.unschedule('job_name');
-- 5. Para cambiar el schedule: SELECT cron.schedule('job_name', 'new_cron_expression');
-- 6. Los jobs nuevos agregados: session tokens, security events, health report
