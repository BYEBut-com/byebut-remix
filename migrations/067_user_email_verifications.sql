-- =====================================================
-- MIGRACIÓN 067: TABLA DE VERIFICACIÓN DE EMAIL
-- Para consentimiento parental verificable (GDPR/COPPA)
-- =====================================================

-- =====================================================
-- USER_EMAIL_VERIFICATIONS
-- Registro de verificaciones de email de padres/tutores
-- =====================================================
CREATE TABLE IF NOT EXISTS user_email_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    
    -- Verification timestamp
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Metadata
    ip_address INET,
    user_agent TEXT,
    
    -- Para evitar duplicados
    CONSTRAINT unique_user_email UNIQUE (user_id, email)
);

-- =====================================================
-- ÍNDICES
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_user_email_verifications_user_id ON user_email_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_user_email_verifications_email ON user_email_verifications(email);
CREATE INDEX IF NOT EXISTS idx_user_email_verifications_verified_at ON user_email_verifications(verified_at DESC);

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================
ALTER TABLE user_email_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own email verifications" ON user_email_verifications;
CREATE POLICY "Users can view own email verifications"
    ON user_email_verifications FOR SELECT
    USING (auth.uid() = user_id);

-- =====================================================
-- COMMENTS
-- =====================================================
COMMENT ON TABLE user_email_verifications IS 'Registro de verificaciones de email para consentimiento parental (GDPR/COPPA)';
COMMENT ON COLUMN user_email_verifications.email IS 'Email verificado del padre/tutor';
COMMENT ON COLUMN user_email_verifications.verified_at IS 'Timestamp de verificación exitosa';
