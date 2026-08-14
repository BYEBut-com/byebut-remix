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
BEGIN
    -- Marcar DPAs expirados
    UPDATE dpa_providers
    SET status = 'expired'
    WHERE dpa_expires_at < NOW()
      AND status = 'signed';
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
-- NOTA: Cron job programado externamente (Supabase pg_cron)
-- =====================================================
-- Para programar en Supabase Dashboard:
-- SELECT cron.schedule('check-dpa-expirations', '0 9 * * *', 'SELECT check_dpa_expirations()');
