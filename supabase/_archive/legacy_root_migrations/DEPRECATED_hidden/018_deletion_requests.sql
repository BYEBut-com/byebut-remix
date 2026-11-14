-- =====================================================
-- MIGRACIÓN 018: SOLICITUDES DE ELIMINACIÓN DE CUENTA
-- Consentimiento + exportación básica (Días 12–20)
-- =====================================================

-- =====================================================
-- DELETION_REQUESTS
-- Registro de solicitudes de eliminación de cuenta (GDPR Art.17)
-- =====================================================
CREATE TABLE IF NOT EXISTS deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Timeline
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    
    -- Metadata
    reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'completed', 'rejected')),
    
    -- Admin
    admin_notes TEXT,
    processed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Para cumplimiento: cuándo se eliminarán efectivamente los datos
    effective_deletion_at TIMESTAMPTZ, -- requested_at + 30 days (grace period)
    
    -- Datos de contexto
    ip_address INET,
    user_agent TEXT
);

-- =====================================================
-- ÍNDICES
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_deletion_requests_user_id ON deletion_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_status ON deletion_requests(status);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_requested_at ON deletion_requests(requested_at DESC);

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================
ALTER TABLE deletion_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own deletion requests" ON deletion_requests;
CREATE POLICY "Users can view own deletion requests"
    ON deletion_requests FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own deletion requests" ON deletion_requests;
CREATE POLICY "Users can insert own deletion requests"
    ON deletion_requests FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- =====================================================
-- FUNCIÓN: Calcular fecha efectiva de eliminación
-- =====================================================
CREATE OR REPLACE FUNCTION set_effective_deletion_date()
RETURNS TRIGGER AS $$
BEGIN
    NEW.effective_deletion_at := NEW.requested_at + INTERVAL '30 days';
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_set_effective_deletion_date ON deletion_requests;
CREATE TRIGGER trg_set_effective_deletion_date
    BEFORE INSERT ON deletion_requests
    FOR EACH ROW
    EXECUTE FUNCTION set_effective_deletion_date();

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON TABLE deletion_requests IS 'Solicitudes de eliminación de cuenta (GDPR Art.17 - Derecho al olvido)';
COMMENT ON COLUMN deletion_requests.status IS 'Estado: pending, processing, completed, rejected';
COMMENT ON COLUMN deletion_requests.effective_deletion_at IS 'Fecha efectiva = requested_at + 30 días (período de gracia)';
COMMENT ON COLUMN deletion_requests.reason IS 'Razón opcional proporcionada por el usuario';

