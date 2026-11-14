-- =====================================================
-- MIGRACIÓN 017: TABLA DE CONSENTIMIENTOS
-- Consentimiento + exportación básica (Días 12–20)
-- =====================================================

-- =====================================================
-- USER_CONSENTS
-- Registro de consentimientos del usuario (GDPR Art.7)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Tipo de consentimiento
    consent_type VARCHAR(50) NOT NULL CHECK (
        consent_type IN (
            'privacy_policy',
            'terms_of_service',
            'parental_consent',
            'data_sharing',
            'marketing_emails'
        )
    ),
    
    -- Metadata de aceptación
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    
    -- Versión del documento aceptado
    document_version VARCHAR(20) NOT NULL,
    
    -- Metadatos adicionales (ej: qué checkboxes específicos)
    additional_metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Estado
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    revoked_at TIMESTAMPTZ,
    
    -- Garantizar solo un consentimiento activo por tipo
    CONSTRAINT unique_active_consent UNIQUE (user_id, consent_type)
);

-- =====================================================
-- ÍNDICES
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_user_consents_user_id ON user_consents(user_id);
CREATE INDEX IF NOT EXISTS idx_user_consents_type ON user_consents(consent_type);
CREATE INDEX IF NOT EXISTS idx_user_consents_active ON user_consents(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_user_consents_accepted_at ON user_consents(accepted_at DESC);

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================
ALTER TABLE user_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own consents" ON user_consents;
CREATE POLICY "Users can view own consents"
    ON user_consents FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own consents" ON user_consents;
CREATE POLICY "Users can insert own consents"
    ON user_consents FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own consents" ON user_consents;
CREATE POLICY "Users can update own consents"
    ON user_consents FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- =====================================================
-- FUNCIÓN: Revocar consentimiento previo al insertar nuevo
-- =====================================================
CREATE OR REPLACE FUNCTION revoke_previous_consent()
RETURNS TRIGGER AS $$
BEGIN
    -- Si ya existe un consentimiento activo del mismo tipo,
    -- lo revocamos antes de insertar el nuevo
    UPDATE user_consents
    SET is_active = FALSE,
        revoked_at = NEW.accepted_at
    WHERE user_id = NEW.user_id
      AND consent_type = NEW.consent_type
      AND is_active = TRUE
      AND id != NEW.id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_revoke_previous_consent ON user_consents;
CREATE TRIGGER trg_revoke_previous_consent
    BEFORE INSERT ON user_consents
    FOR EACH ROW
    EXECUTE FUNCTION revoke_previous_consent();

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON TABLE user_consents IS 'Registro de consentimientos del usuario (GDPR Art.7, COPPA, LGPD)';
COMMENT ON COLUMN user_consents.consent_type IS 'Tipo: privacy_policy, terms_of_service, parental_consent, data_sharing, marketing_emails';
COMMENT ON COLUMN user_consents.document_version IS 'Versión del documento aceptado (ej: 1.0, 2.1)';
COMMENT ON COLUMN user_consents.is_active IS 'Falso si fue revocado o reemplazado por una versión más reciente';

