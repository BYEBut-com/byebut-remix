-- =====================================================
-- MIGRACIÓN: DATA EXPORTS TABLE - GDPR Art. 20
-- Tracking de exportaciones de datos
-- =====================================================
--
-- Fecha: 2026-08-04
-- Autor: ByeBut Security Team
-- Severidad: P0 - CRÍTICA (Compliance GDPR Art. 20)
--
-- Descripción:
-- Tabla para tracking de exportaciones de datos:
-- - Status tracking (pending, processing, completed, failed)
-- - Progress tracking (0-100%)
-- - Download URLs con expiración
-- - Error logging
--
-- =====================================================

-- =====================================================
-- TABLA: data_exports
-- =====================================================
CREATE TABLE IF NOT EXISTS data_exports (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    format TEXT NOT NULL CHECK (format IN ('json', 'csv')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
    current_step TEXT,
    download_url TEXT,
    expires_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    file_size_bytes BIGINT,
    include_audit_logs BOOLEAN DEFAULT TRUE,
    max_audit_logs INTEGER DEFAULT 500,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_data_exports_user ON data_exports(user_id);
CREATE INDEX IF NOT EXISTS idx_data_exports_status ON data_exports(status);
CREATE INDEX IF NOT EXISTS idx_data_exports_created ON data_exports(created_at DESC);

COMMENT ON TABLE data_exports IS 'Tracking de exportaciones de datos (GDPR Art. 20 - Right to Data Portability)';
COMMENT ON COLUMN data_exports.status IS 'pending: en cola | processing: procesando | completed: listo para descarga | failed: error';
COMMENT ON COLUMN data_exports.progress IS 'Progreso de 0 a 100%';
COMMENT ON COLUMN data_exports.download_url IS 'R2 signed URL con TTL de 5 minutos';

-- =====================================================
-- AUDIT TRIGGER
-- =====================================================
CREATE OR REPLACE FUNCTION audit_data_export_changes()
RETURNS TRIGGER AS $$
BEGIN
    -- Registrar cambio de estado en audit_log
    INSERT INTO audit_log (
        event_type,
        event_timestamp,
        actor_type,
        actor_id,
        resource_type,
        resource_id,
        action,
        additional_metadata
    ) VALUES (
        'data_export_status_changed',
        NOW(),
        'system',
        NEW.user_id,
        'data_export',
        NEW.id,
        CASE
            WHEN TG_OP = 'INSERT' THEN 'created'
            WHEN OLD.status != NEW.status THEN NEW.status
            ELSE 'updated'
        END,
        jsonb_build_object(
            'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
            'new_status', NEW.status,
            'progress', NEW.progress,
            'format', NEW.format
        )
    );

    -- Actualizar timestamp
    NEW.updated_at = NOW();
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER audit_data_export_changes
    BEFORE INSERT OR UPDATE ON data_exports
    FOR EACH ROW
    EXECUTE FUNCTION audit_data_export_changes();

-- =====================================================
-- FUNCIÓN: Cleanup expired exports (cron job)
-- =====================================================
CREATE OR REPLACE FUNCTION cleanup_expired_data_exports()
RETURNS void AS $$
DECLARE
    rows_deleted INTEGER;
BEGIN
    -- Eliminar exports completados hace más de 24 horas
    DELETE FROM data_exports
    WHERE status = 'completed'
      AND completed_at < NOW() - INTERVAL '24 hours';

    GET DIAGNOSTICS rows_deleted = ROW_COUNT;

    RAISE NOTICE '[Cleanup] 🗑️  Deleted % expired data exports', rows_deleted;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- RLS POLICIES
-- =====================================================
ALTER TABLE data_exports ENABLE ROW LEVEL SECURITY;

-- Service role puede ver todos los exports
CREATE POLICY "Service role can view all data exports"
    ON data_exports FOR SELECT
    USING (auth.role() = 'service_role');

-- Usuarios solo pueden ver sus propios exports
CREATE POLICY "Users can view their own data exports"
    ON data_exports FOR SELECT
    USING (auth.uid() = user_id);

-- Service role puede gestionar exports
CREATE POLICY "Service role can manage data exports"
    ON data_exports FOR ALL
    USING (auth.role() = 'service_role');

-- =====================================================
-- PROGRAMAR CRON JOB: Cleanup exports diario
-- =====================================================
SELECT cron.schedule(
    'cleanup-expired-data-exports',
    '0 4 * * *',  -- Diario a las 04:00 UTC
    $$SELECT cleanup_expired_data_exports()$$
);

-- =====================================================
-- EJEMPLOS DE USO
-- =====================================================

-- Ver exports de un usuario:
-- SELECT id, format, status, progress, created_at
-- FROM data_exports
-- WHERE user_id = '123e4567-e89b-12d3-a456-426614174000'
-- ORDER BY created_at DESC;

-- Ver exports pendientes:
-- SELECT id, user_id, format, status, progress, current_step
-- FROM data_exports
-- WHERE status IN ('pending', 'processing')
-- ORDER BY created_at ASC;
