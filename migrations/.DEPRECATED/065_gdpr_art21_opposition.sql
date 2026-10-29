-- =====================================================
-- MIGRACIÓN 065: DERECHO DE OPOSICIÓN (GDPR ART. 21)
-- =====================================================

-- Agregar columnas a user_consents para registrar oposición
ALTER TABLE user_consents 
ADD COLUMN IF NOT EXISTS opposed BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS opposition_reason TEXT,
ADD COLUMN IF NOT EXISTS opposition_at TIMESTAMPTZ;

-- Índice para buscar consentimientos opuestos
CREATE INDEX IF NOT EXISTS idx_user_consents_opposed ON user_consents(opposed) WHERE opposed = TRUE;

-- =====================================================
-- COMMENT
-- =====================================================
COMMENT ON COLUMN user_consents.opposed IS 'Indica si el usuario se opuso al tratamiento de datos (GDPR Art. 21)';
COMMENT ON COLUMN user_consents.opposition_reason IS 'Razón proporcionada por el usuario para la oposición';
COMMENT ON COLUMN user_consents.opposition_at IS 'Timestamp cuando se registró la oposición';
