-- =====================================================
-- MIGRACIÓN: DPA PROVIDERS TABLE - GDPR Art. 28
-- Gestión de Data Processing Agreements con proveedores
-- =====================================================
--
-- Fecha: 2026-08-04
-- Autor: ByeBut Security Team
-- Severidad: P0 - CRÍTICA (Compliance GDPR Art. 28)
--
-- Descripción:
-- Tabla para gestionar DPAs con proveedores externos:
-- - Supabase (database hosting)
-- - Mercado Pago (payment processing)
-- - Stripe (payment processing)
-- - SendGrid (email delivery)
-- - Cloudflare R2 (file storage)
--
-- =====================================================

-- =====================================================
-- TABLA: dpa_providers
-- =====================================================
CREATE TABLE IF NOT EXISTS dpa_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    provider_type TEXT NOT NULL CHECK (provider_type IN ('database', 'payment', 'email', 'storage', 'cdn', 'analytics')),
    dpa_signed_at TIMESTAMP WITH TIME ZONE,
    dpa_expires_at TIMESTAMP WITH TIME ZONE,
    dpa_version TEXT,
    dpa_document_url TEXT,
    status TEXT NOT NULL DEFAULT 'unsigned' CHECK (status IN ('signed', 'expired', 'unsigned', 'pending_renewal')),
    contact_email TEXT,
    contact_name TEXT,
    last_reviewed_at TIMESTAMP WITH TIME ZONE,
    next_review_date TIMESTAMP WITH TIME ZONE,
    compliance_notes TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_dpa_providers_status ON dpa_providers(status);
CREATE INDEX IF NOT EXISTS idx_dpa_providers_type ON dpa_providers(provider_type);
CREATE INDEX IF NOT EXISTS idx_dpa_providers_expires ON dpa_providers(dpa_expires_at) WHERE dpa_expires_at IS NOT NULL;

COMMENT ON TABLE dpa_providers IS 'Gestión de Data Processing Agreements (GDPR Art. 28) con proveedores externos';
COMMENT ON COLUMN dpa_providers.status IS 'signed: DPA activo | expired: DPA vencido | unsigned: sin DPA | pending_renewal: en renovación';
COMMENT ON COLUMN dpa_providers.next_review_date IS 'Fecha de próxima revisión de DPA (recomendado: anual)';

-- =====================================================
-- AUDIT TRIGGER: Registrar cambios de estado DPA
-- =====================================================
CREATE OR REPLACE FUNCTION audit_dpa_status_changes()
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
        'dpa_status_changed',
        NOW(),
        'system',
        auth.uid(),
        'dpa_provider',
        NEW.id::TEXT,
        CASE
            WHEN TG_OP = 'INSERT' THEN 'created'
            WHEN OLD.status != NEW.status THEN 'status_updated'
            ELSE 'updated'
        END,
        jsonb_build_object(
            'provider_name', NEW.name,
            'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
            'new_status', NEW.status,
            'dpa_version', NEW.dpa_version,
            'expires_at', NEW.dpa_expires_at
        )
    );

    -- Actualizar timestamp
    NEW.updated_at = NOW();
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER audit_dpa_changes
    BEFORE INSERT OR UPDATE ON dpa_providers
    FOR EACH ROW
    EXECUTE FUNCTION audit_dpa_status_changes();

-- =====================================================
-- FUNCIÓN: Verificar estado de DPA antes de operaciones sensibles
-- =====================================================
CREATE OR REPLACE FUNCTION check_dpa_compliance(provider_name_param TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    provider_status TEXT;
    provider_expires TIMESTAMP WITH TIME ZONE;
BEGIN
    SELECT status, dpa_expires_at
    INTO provider_status, provider_expires
    FROM dpa_providers
    WHERE name = provider_name_param;

    -- Si no existe el proveedor, rechazar
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Provider % not found in DPA registry', provider_name_param;
    END IF;

    -- Si está unsigned, rechazar
    IF provider_status = 'unsigned' THEN
        RAISE EXCEPTION 'Provider % does not have a signed DPA (GDPR Art. 28 violation)', provider_name_param;
    END IF;

    -- Si está expired, rechazar
    IF provider_status = 'expired' OR (provider_expires IS NOT NULL AND provider_expires < NOW()) THEN
        RAISE EXCEPTION 'Provider % DPA has expired (expires: %)', provider_name_param, provider_expires;
    END IF;

    -- Si está pending_renewal, permitir pero log warning
    IF provider_status = 'pending_renewal' THEN
        RAISE WARNING 'Provider % DPA is pending renewal - operations allowed but review required', provider_name_param;
    END IF;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION check_dpa_compliance IS 'Valida que un proveedor tenga DPA vigente antes de operaciones sensibles (GDPR Art. 28)';

-- =====================================================
-- FUNCIÓN: Verificar expiración de DPAs (cron job)
-- =====================================================
CREATE OR REPLACE FUNCTION check_dpa_expirations()
RETURNS void AS $$
DECLARE
    provider RECORD;
    days_until_expiry INTEGER;
BEGIN
    -- Marcar DPAs expirados
    UPDATE dpa_providers
    SET status = 'expired'
    WHERE dpa_expires_at < NOW()
      AND status = 'signed';

    -- Alertar DPAs que expiran en 30 días
    FOR provider IN
        SELECT id, name, dpa_expires_at
        FROM dpa_providers
        WHERE dpa_expires_at BETWEEN NOW() AND NOW() + INTERVAL '30 days'
          AND status = 'signed'
    LOOP
        days_until_expiry := EXTRACT(DAY FROM (provider.dpa_expires_at - NOW()));
        
        -- Registrar alerta en audit_log
        INSERT INTO audit_log (
            event_type,
            event_timestamp,
            actor_type,
            resource_type,
            resource_id,
            action,
            additional_metadata
        ) VALUES (
            'dpa_expiration_warning',
            NOW(),
            'system',
            'dpa_provider',
            provider.id::TEXT,
            'expiration_alert',
            jsonb_build_object(
                'provider_name', provider.name,
                'expires_in_days', days_until_expiry,
                'expires_at', provider.dpa_expires_at,
                'severity', CASE
                    WHEN days_until_expiry <= 7 THEN 'critical'
                    WHEN days_until_expiry <= 14 THEN 'high'
                    ELSE 'medium'
                END
            )
        );

        RAISE NOTICE '[DPA Alert] ⚠️  Provider % DPA expires in % days', provider.name, days_until_expiry;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- SEED DATA: Proveedores conocidos
-- =====================================================
INSERT INTO dpa_providers (name, provider_type, status, compliance_notes)
VALUES
    ('Supabase', 'database', 'unsigned', 'Database hosting provider - DPA required before production'),
    ('Mercado Pago', 'payment', 'unsigned', 'Payment processing for LATAM - DPA required'),
    ('Stripe', 'payment', 'unsigned', 'Payment processing global - DPA required'),
    ('SendGrid', 'email', 'unsigned', 'Email delivery service - DPA required for parental verification'),
    ('Cloudflare R2', 'storage', 'unsigned', 'Binary and data export storage - DPA required')
ON CONFLICT (name) DO NOTHING;

-- =====================================================
-- RLS POLICIES
-- =====================================================
ALTER TABLE dpa_providers ENABLE ROW LEVEL SECURITY;

-- Service role puede ver todos los proveedores
CREATE POLICY "Service role can view all DPA providers"
    ON dpa_providers FOR SELECT
    USING (auth.role() = 'service_role');

-- Solo service role puede modificar (admin UI)
CREATE POLICY "Service role can manage DPA providers"
    ON dpa_providers FOR ALL
    USING (auth.role() = 'service_role');

-- =====================================================
-- PROGRAMAR CRON JOB: Verificar expiraciones diarias
-- =====================================================
SELECT cron.schedule(
    'check-dpa-expirations',
    '0 9 * * *',  -- Diario a las 09:00 UTC
    $$SELECT check_dpa_expirations()$$
);

-- =====================================================
-- EJEMPLOS DE USO
-- =====================================================

-- Verificar compliance antes de operación sensible:
-- SELECT check_dpa_compliance('Supabase');

-- Listar proveedores que requieren atención:
-- SELECT name, status, dpa_expires_at
-- FROM dpa_providers
-- WHERE status IN ('unsigned', 'expired', 'pending_renewal')
-- ORDER BY dpa_expires_at NULLS LAST;

-- Actualizar estado de DPA:
-- UPDATE dpa_providers
-- SET status = 'signed',
--     dpa_signed_at = NOW(),
--     dpa_expires_at = NOW() + INTERVAL '1 year',
--     dpa_version = 'v2.0',
--     dpa_document_url = 'https://docs.example.com/dpa-v2.pdf'
-- WHERE name = 'Supabase';
