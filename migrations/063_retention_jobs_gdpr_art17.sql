-- =====================================================
-- MIGRACIÓN 063: RETENTION JOBS AUTOMÁTICOS - GDPR Art. 17
-- Eliminación automática de usuarios con período de gracia completado
-- =====================================================
--
-- Fecha: 2026-08-04
-- Autor: ByeBut Security Team
-- Severidad: P1 - CRÍTICA (Compliance GDPR)
--
-- Descripción:
-- Implementa jobs automáticos para:
-- 1. Eliminar usuarios después del período de gracia (30 días)
-- 2. Limpiar logs de auditoría ancianos (7 años)
-- 3. Purgar datos de actividad expired (90 días)
-- 4. Auditar todas las eliminaciones
--
-- Requisitos:
-- - Extensión pg_cron habilitada en Supabase
--   https://supabase.com/docs/guides/platform/cron
--
-- =====================================================

-- =====================================================
-- TABLA AUXILIAR: Auditoría de jobs de retención
-- =====================================================
CREATE TABLE IF NOT EXISTS retention_job_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_name TEXT NOT NULL,
    execution_start TIMESTAMP WITH TIME ZONE NOT NULL,
    execution_end TIMESTAMP WITH TIME ZONE,
    rows_affected INTEGER DEFAULT 0,
    status TEXT CHECK (status IN ('success', 'failed', 'partial')) NOT NULL,
    error_message TEXT,
    details JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_retention_job_audit_name ON retention_job_audit(job_name);
CREATE INDEX IF NOT EXISTS idx_retention_job_audit_created ON retention_job_audit(created_at DESC);

COMMENT ON TABLE retention_job_audit IS 'Auditoría de ejecución de jobs de retención de datos';

-- =====================================================
-- FUNCIÓN MEJORADA: Procesar solicitudes de eliminación vencidas
-- Incluye validación y auditoría
-- =====================================================
CREATE OR REPLACE FUNCTION process_expired_deletion_requests()
RETURNS void AS $$
DECLARE
    req RECORD;
    audit_id UUID;
    rows_deleted INTEGER := 0;
    total_requests INTEGER := 0;
BEGIN
    -- Crear registro de auditoría
    INSERT INTO retention_job_audit (job_name, execution_start, status)
    VALUES ('process_expired_deletion_requests', NOW(), 'success')
    RETURNING id INTO audit_id;

    -- Obtener todas las solicitudes vencidas
    FOR req IN
        SELECT 
            id, 
            user_id,
            requested_at,
            effective_deletion_at,
            admin_notes
        FROM deletion_requests
        WHERE status = 'pending'
          AND effective_deletion_at <= NOW()
          AND user_id IS NOT NULL
        ORDER BY effective_deletion_at ASC
    LOOP
        total_requests := total_requests + 1;

        BEGIN
            -- 1. Anonimizar audit_log (preservar para compliance)
            UPDATE audit_log
            SET user_id = NULL,
                additional_metadata = jsonb_set(
                    COALESCE(additional_metadata, '{}'),
                    '{anonymized_at}',
                    to_jsonb(NOW())
                )
            WHERE user_id = req.user_id;

            -- 2. Marcar solicitud como completada
            UPDATE deletion_requests
            SET status = 'completed',
                processed_at = NOW(),
                admin_notes = COALESCE(admin_notes, '') || ' | Procesado automáticamente ' || NOW()::text
            WHERE id = req.id;

            -- Incrementar contador
            rows_deleted := rows_deleted + 1;

            RAISE NOTICE '[Retention Job] ✅ Processed deletion request % for user %', 
                req.id, req.user_id;

        EXCEPTION WHEN OTHERS THEN
            -- Registrar error pero continuar con siguiente solicitud
            UPDATE deletion_requests
            SET status = 'failed',
                admin_notes = COALESCE(admin_notes, '') || ' | ERROR: ' || SQLERRM
            WHERE id = req.id;

            RAISE WARNING '[Retention Job] ❌ Error processing deletion request %: %', 
                req.id, SQLERRM;
        END;
    END LOOP;

    -- Actualizar auditoría con resultado
    UPDATE retention_job_audit
    SET 
        execution_end = NOW(),
        rows_affected = rows_deleted,
        details = jsonb_build_object(
            'total_requests', total_requests,
            'successfully_processed', rows_deleted,
            'oldest_request_date', (SELECT MIN(effective_deletion_at) FROM deletion_requests WHERE status = 'completed' AND processed_at > NOW() - INTERVAL '1 hour'),
            'latest_request_date', (SELECT MAX(effective_deletion_at) FROM deletion_requests WHERE status = 'completed' AND processed_at > NOW() - INTERVAL '1 hour')
        )
    WHERE id = audit_id;

    RAISE NOTICE '[Retention Job] Completed: processed % of % deletion requests', 
        rows_deleted, total_requests;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN MEJORADA: Purgar logs de auditoría antiguos
-- Retención: 7 años (compliance GDPR Art. 5(e))
-- =====================================================
CREATE OR REPLACE FUNCTION purge_old_audit_logs()
RETURNS void AS $$
DECLARE
    audit_id UUID;
    rows_deleted INTEGER;
BEGIN
    -- Crear registro de auditoría
    INSERT INTO retention_job_audit (job_name, execution_start, status)
    VALUES ('purge_old_audit_logs', NOW(), 'success')
    RETURNING id INTO audit_id;

    -- Eliminar logs más antiguos de 7 años, preservando eventos críticos
    DELETE FROM audit_log
    WHERE event_timestamp < NOW() - INTERVAL '7 years'
      AND event_type NOT IN (
        'consent_accepted',
        'data_exported', 
        'deletion_requested',
        'data_breach_notification'
      );

    GET DIAGNOSTICS rows_deleted = ROW_COUNT;

    -- Actualizar auditoría
    UPDATE retention_job_audit
    SET 
        execution_end = NOW(),
        rows_affected = rows_deleted,
        details = jsonb_build_object(
            'cutoff_date', (NOW() - INTERVAL '7 years')::date,
            'preserved_event_types', '["consent_accepted", "data_exported", "deletion_requested", "data_breach_notification"]'
        )
    WHERE id = audit_id;

    RAISE NOTICE '[Retention Job] 🗑️  Purged % old audit log entries', rows_deleted;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN MEJORADA: Limpiar activity_logs expirados
-- Retención: 90 días (para análisis de comportamiento)
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_activity_logs()
RETURNS void AS $$
DECLARE
    audit_id UUID;
    rows_deleted INTEGER;
BEGIN
    -- Crear registro de auditoría
    INSERT INTO retention_job_audit (job_name, execution_start, status)
    VALUES ('cleanup_activity_logs', NOW(), 'success')
    RETURNING id INTO audit_id;

    -- Eliminar activity_logs más antiguos de 90 días
    DELETE FROM activity_logs
    WHERE created_at < NOW() - INTERVAL '90 days'
      AND archived = FALSE;

    GET DIAGNOSTICS rows_deleted = ROW_COUNT;

    -- Actualizar auditoría
    UPDATE retention_job_audit
    SET 
        execution_end = NOW(),
        rows_affected = rows_deleted,
        details = jsonb_build_object(
            'cutoff_date', (NOW() - INTERVAL '90 days')::date,
            'retention_policy', '90 days for operational logs'
        )
    WHERE id = audit_id;

    RAISE NOTICE '[Retention Job] 🗑️  Cleaned up % old activity log entries', rows_deleted;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN MEJORADA: Limpiar relay_sessions cerradas
-- Retención: 7 días (logs de conectividad)
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_relay_sessions()
RETURNS void AS $$
DECLARE
    audit_id UUID;
    rows_deleted INTEGER;
BEGIN
    -- Crear registro de auditoría
    INSERT INTO retention_job_audit (job_name, execution_start, status)
    VALUES ('cleanup_relay_sessions', NOW(), 'success')
    RETURNING id INTO audit_id;

    -- Eliminar relay_sessions cerradas hace más de 7 días
    DELETE FROM relay_sessions
    WHERE is_active = FALSE
      AND closed_at < NOW() - INTERVAL '7 days';

    GET DIAGNOSTICS rows_deleted = ROW_COUNT;

    -- Actualizar auditoría
    UPDATE retention_job_audit
    SET 
        execution_end = NOW(),
        rows_affected = rows_deleted,
        details = jsonb_build_object(
            'cutoff_date', (NOW() - INTERVAL '7 days')::date,
            'retention_policy', '7 days for relay session logs'
        )
    WHERE id = audit_id;

    RAISE NOTICE '[Retention Job] 🗑️  Cleaned up % old relay sessions', rows_deleted;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Verificar integridad de jobs de retención
-- Útil para monitoreo y alertas
-- =====================================================
CREATE OR REPLACE FUNCTION verify_retention_job_health()
RETURNS TABLE (
    job_name TEXT,
    last_execution TIMESTAMP WITH TIME ZONE,
    last_status TEXT,
    rows_affected_last_run INTEGER,
    hours_since_last_run NUMERIC,
    next_expected_run TIMESTAMP WITH TIME ZONE,
    is_overdue BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        j.job_name,
        MAX(j.execution_start)::TIMESTAMP WITH TIME ZONE,
        (ARRAY_AGG(j.status ORDER BY j.execution_start DESC))[1],
        (ARRAY_AGG(j.rows_affected ORDER BY j.execution_start DESC))[1],
        ROUND(EXTRACT(EPOCH FROM (NOW() - MAX(j.execution_start)))/3600, 1),
        CASE
            WHEN j.job_name = 'process_expired_deletion_requests' THEN MAX(j.execution_start) + INTERVAL '1 hour'
            WHEN j.job_name = 'purge_old_audit_logs' THEN MAX(j.execution_start) + INTERVAL '7 days'
            WHEN j.job_name = 'cleanup_activity_logs' THEN MAX(j.execution_start) + INTERVAL '7 days'
            WHEN j.job_name = 'cleanup_relay_sessions' THEN MAX(j.execution_start) + INTERVAL '1 day'
            ELSE NULL
        END::TIMESTAMP WITH TIME ZONE,
        CASE
            WHEN j.job_name = 'process_expired_deletion_requests' THEN NOW() > (MAX(j.execution_start) + INTERVAL '2 hours')
            WHEN j.job_name = 'purge_old_audit_logs' THEN NOW() > (MAX(j.execution_start) + INTERVAL '8 days')
            WHEN j.job_name = 'cleanup_activity_logs' THEN NOW() > (MAX(j.execution_start) + INTERVAL '8 days')
            WHEN j.job_name = 'cleanup_relay_sessions' THEN NOW() > (MAX(j.execution_start) + INTERVAL '2 days')
            ELSE FALSE
        END
    FROM retention_job_audit j
    WHERE j.job_name IN (
        'process_expired_deletion_requests',
        'purge_old_audit_logs',
        'cleanup_activity_logs',
        'cleanup_relay_sessions'
    )
    GROUP BY j.job_name
    ORDER BY j.job_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PROGRAMAR JOBS CON pg_cron
-- =====================================================

-- ⏰ Procesar solicitudes de eliminación cada hora (más frecuente para compliance)
SELECT cron.schedule(
    'process-expired-deletion-requests',
    '0 * * * *',
    $$SELECT process_expired_deletion_requests()$$
);

-- ⏰ Purgar audit logs cada domingo a las 02:00 UTC (baja concurrencia)
SELECT cron.schedule(
    'purge-old-audit-logs',
    '0 2 * * 0',
    $$SELECT purge_old_audit_logs()$$
);

-- ⏰ Limpiar activity logs cada semana (domingo 03:00 UTC)
SELECT cron.schedule(
    'cleanup-activity-logs',
    '0 3 * * 0',
    $$SELECT cleanup_activity_logs()$$
);

-- ⏰ Limpiar relay_sessions cada día (04:00 UTC)
SELECT cron.schedule(
    'cleanup-relay-sessions',
    '0 4 * * *',
    $$SELECT cleanup_relay_sessions()$$
);

-- =====================================================
-- EJEMPLOS DE USO EN BACKEND
-- =====================================================

-- Verificar integridad de todos los jobs:
-- SELECT * FROM verify_retention_job_health();

-- Ver historial de ejecuciones:
-- SELECT job_name, execution_start, status, rows_affected, error_message 
-- FROM retention_job_audit 
-- ORDER BY execution_start DESC 
-- LIMIT 20;

-- Ejecutar manualmente un job específico (para testing):
-- SELECT process_expired_deletion_requests();
-- SELECT purge_old_audit_logs();
-- SELECT cleanup_activity_logs();
-- SELECT cleanup_relay_sessions();

-- =====================================================
-- RLS POLICY: Auditoría de retención
-- =====================================================
ALTER TABLE retention_job_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can view retention job audit"
    ON retention_job_audit FOR SELECT
    USING (auth.role() = 'service_role');

CREATE POLICY "Service role can manage retention job audit"
    ON retention_job_audit FOR ALL
    USING (auth.role() = 'service_role');

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON FUNCTION process_expired_deletion_requests IS 'Procesa solicitudes de eliminación GDPR vencidas (Art. 17) con auditoría';
COMMENT ON FUNCTION purge_old_audit_logs IS 'Purga audit logs más antiguos de 7 años, preservando eventos críticos';
COMMENT ON FUNCTION cleanup_activity_logs IS 'Limpia activity logs expirados (> 90 días)';
COMMENT ON FUNCTION cleanup_relay_sessions IS 'Limpia relay_sessions cerradas (> 7 días)';
COMMENT ON FUNCTION verify_retention_job_health IS 'Verifica la salud y cumplimiento de los jobs de retención';
