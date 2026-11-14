-- =====================================================
-- MIGRACIÓN 019: POLÍTICA DE RETENCIÓN DE DATOS
-- Jobs automáticos de limpieza (GDPR Art. 5(e))
-- =====================================================
--
-- Requisitos:
-- 1. La extensión pg_cron debe estar habilitada en Supabase
--    (ver: https://supabase.com/docs/guides/platform/cron)
-- Si pg_cron no está disponible, estos jobs pueden ejecutarse
-- manualmente o mediante un scheduler externo.
--
-- =====================================================

-- =====================================================
-- FUNCIÓN: Limpiar relay_sessions cerradas
-- Retención: 7 días después de cerradas
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_relay_sessions()
RETURNS void AS $$
BEGIN
    DELETE FROM relay_sessions
    WHERE is_active = FALSE
      AND closed_at < NOW() - INTERVAL '7 days';
    
    RAISE NOTICE '[Retention] Cleaned up relay_sessions older than 7 days';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Limpiar activity_logs antiguos
-- Retención: 90 días
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_activity_logs()
RETURNS void AS $$
BEGIN
    DELETE FROM activity_logs
    WHERE created_at < NOW() - INTERVAL '90 days';
    
    RAISE NOTICE '[Retention] Cleaned up activity_logs older than 90 days';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Limpiar family_challenges completados
-- Retención: 1 año después de completados
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_family_challenges()
RETURNS void AS $$
BEGIN
    DELETE FROM family_challenges
    WHERE status = 'completed'
      AND updated_at < NOW() - INTERVAL '1 year';
    
    RAISE NOTICE '[Retention] Cleaned up completed family_challenges older than 1 year';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Anonimizar audit_log de usuarios eliminados
-- Retención: audit_log se conserva 7 años, pero se anonimiza
-- =====================================================
CREATE OR REPLACE FUNCTION anonymize_audit_log_user(user_id_to_anonymize UUID)
RETURNS void AS $$
BEGIN
    UPDATE audit_log
    SET user_id = NULL,
        additional_metadata = additional_metadata || '{"anonymized_at": "' || NOW()::text || '"}'
    WHERE user_id = user_id_to_anonymize;
    
    RAISE NOTICE '[Retention] Anonymized audit_log for user %', user_id_to_anonymize;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FUNCIÓN: Procesar solicitudes de eliminación vencidas
-- Ejecuta la eliminación real después del período de gracia (30 días)
-- =====================================================
CREATE OR REPLACE FUNCTION process_expired_deletion_requests()
RETURNS void AS $$
DECLARE
    req RECORD;
BEGIN
    FOR req IN
        SELECT id, user_id
        FROM deletion_requests
        WHERE status = 'pending'
          AND effective_deletion_at <= NOW()
    LOOP
        -- Anonimizar audit_log para este usuario
        PERFORM anonymize_audit_log_user(req.user_id);
        
        -- Marcar como procesada
        UPDATE deletion_requests
        SET status = 'completed',
            processed_at = NOW(),
            admin_notes = 'Eliminación automática por vencimiento del período de gracia'
        WHERE id = req.id;
        
        -- Nota: La eliminación real en cascada se maneja mediante
        -- las foreign keys con ON DELETE CASCADE:
        -- - user_consents (ON DELETE CASCADE)
        -- - devices (ON DELETE CASCADE)
        -- - deletion_requests (ON DELETE CASCADE)
        -- - subscriptions (depende de diseño)
        --
        -- La eliminación del usuario de auth debe hacerse mediante
        -- admin.deleteUser de Supabase desde el backend.
        
        RAISE NOTICE '[Retention] Processed deletion request % for user %', req.id, req.user_id;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PROGRAMAR JOBS (si pg_cron está disponible)
-- =====================================================

-- Limpiar relay_sessions cada día a las 03:00
SELECT cron.schedule(
    'cleanup-relay-sessions',
    '0 3 * * *',
    $$SELECT cleanup_relay_sessions()$$
);

-- Limpiar activity_logs cada semana (domingo 04:00)
SELECT cron.schedule(
    'cleanup-activity-logs',
    '0 4 * * 0',
    $$SELECT cleanup_activity_logs()$$
);

-- Limpiar family_challenges cada mes (día 1, 05:00)
SELECT cron.schedule(
    'cleanup-family-challenges',
    '0 5 1 * *',
    $$SELECT cleanup_family_challenges()$$
);

-- Procesar solicitudes de eliminación vencidas cada hora
SELECT cron.schedule(
    'process-expired-deletion-requests',
    '0 * * * *',
    $$SELECT process_expired_deletion_requests()$$
);

-- =====================================================
-- FUNCIÓN AUXILIAR: Verificar estado de los jobs
-- =====================================================
CREATE OR REPLACE FUNCTION check_retention_jobs_status()
RETURNS TABLE (
    job_name TEXT,
    last_run TIMESTAMPTZ,
    next_run TIMESTAMPTZ,
    status TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        j.jobname::TEXT,
        j.last_run::TIMESTAMPTZ,
        j.next_run::TIMESTAMPTZ,
        CASE WHEN j.active THEN 'active' ELSE 'inactive' END::TEXT
    FROM cron.job j
    WHERE j.jobname LIKE 'cleanup-%' OR j.jobname = 'process-expired-deletion-requests'
    ORDER BY j.jobname;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON FUNCTION cleanup_relay_sessions IS 'Limpia relay_sessions cerradas con más de 7 días (GDPR Art. 5(e))';
COMMENT ON FUNCTION cleanup_activity_logs IS 'Limpia activity_logs con más de 90 días (GDPR Art. 5(e))';
COMMENT ON FUNCTION cleanup_family_challenges IS 'Limpia family_challenges completados hace más de 1 año';
COMMENT ON FUNCTION anonymize_audit_log_user IS 'Anonimiza registros de audit_log para un usuario (GDPR Art. 17)';
COMMENT ON FUNCTION process_expired_deletion_requests IS 'Procesa solicitudes de eliminación vencidas (período de gracia de 30 días)';

