-- =============================================================================
-- FASE 8: ENCRIPTACIÓN DE DATOS SENSIBLES EN JSONB
-- =============================================================================
-- Identificar y encriptar JSONB columns con datos sensibles
-- Usa pgcrypto para encriptación a nivel columna
-- =============================================================================

BEGIN;

\echo '=== FASE 8: Encrypting Sensitive JSONB Data ==='

-- =============================================================================
-- 1. VERIFY pgcrypto EXTENSION
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

\echo '--- pgcrypto extension enabled ---'

-- =============================================================================
-- 2. CREATE ENCRYPTION KEY MANAGEMENT TABLE
-- =============================================================================

CREATE TABLE IF NOT EXISTS encryption_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name VARCHAR NOT NULL UNIQUE, -- e.g., 'master_key', 'sso_key'
  key_version INT DEFAULT 1,
  encryption_algorithm VARCHAR DEFAULT 'AES-256', -- pgcrypto default
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  rotated_at TIMESTAMPTZ,
  notes TEXT
);

INSERT INTO encryption_keys (key_name, notes)
VALUES ('master_key', 'Master encryption key for sensitive JSONB data');

\echo '--- Encryption key management table created ---'

-- =============================================================================
-- 3. ORGANIZATIONS TABLE - Encriptar SSO config
-- =============================================================================

\echo '--- Encrypting organizations.sso_config ---'

-- Agregar columna encriptada (si no existe)
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS sso_config_encrypted BYTEA;

-- Encriptar datos existentes
UPDATE organizations 
SET sso_config_encrypted = pgp_sym_encrypt(
  COALESCE(sso_config::TEXT, '{}'), 
  (SELECT key_name FROM encryption_keys WHERE key_name = 'master_key')
)
WHERE sso_config IS NOT NULL 
  AND sso_config_encrypted IS NULL;

\echo '--- Organizations.sso_config encrypted ---'

-- =============================================================================
-- 4. AUDIT LOG TABLE - Encriptar additional_metadata
-- =============================================================================

\echo '--- Encrypting audit_log.additional_metadata ---'

ALTER TABLE audit_log 
ADD COLUMN IF NOT EXISTS additional_metadata_encrypted BYTEA;

UPDATE audit_log 
SET additional_metadata_encrypted = pgp_sym_encrypt(
  COALESCE(additional_metadata::TEXT, '{}'), 
  (SELECT key_name FROM encryption_keys WHERE key_name = 'master_key')
)
WHERE additional_metadata IS NOT NULL 
  AND additional_metadata_encrypted IS NULL;

\echo '--- audit_log.additional_metadata encrypted ---'

-- =============================================================================
-- 5. SUBSCRIPTIONS TABLE - Encriptar metadata
-- =============================================================================

\echo '--- Encrypting subscriptions metadata ---'

-- Identificar cuál columna tiene datos sensibles (suponiendo JSON con payment info)
-- Si tienes columns como: payment_metadata, billing_metadata, etc.

-- Ejemplo (descomenta según tu estructura):
-- ALTER TABLE subscriptions 
-- ADD COLUMN IF NOT EXISTS payment_metadata_encrypted BYTEA;
-- 
-- UPDATE subscriptions 
-- SET payment_metadata_encrypted = pgp_sym_encrypt(
--   payment_metadata::TEXT, 
--   (SELECT key_name FROM encryption_keys WHERE key_name = 'master_key')
-- )
-- WHERE payment_metadata_encrypted IS NULL;

\echo '--- (Subscriptions: manual review needed) ---'

-- =============================================================================
-- 6. DUNNING STATES - Encriptar retry_schedule
-- =============================================================================

\echo '--- Encrypting dunning_states.retry_schedule ---'

ALTER TABLE dunning_states 
ADD COLUMN IF NOT EXISTS retry_schedule_encrypted BYTEA;

UPDATE dunning_states 
SET retry_schedule_encrypted = pgp_sym_encrypt(
  COALESCE(retry_schedule::TEXT, '{}'), 
  (SELECT key_name FROM encryption_keys WHERE key_name = 'master_key')
)
WHERE retry_schedule IS NOT NULL 
  AND retry_schedule_encrypted IS NULL;

\echo '--- dunning_states.retry_schedule encrypted ---'

-- =============================================================================
-- 7. CREATE DECRYPT FUNCTIONS (para aplicación)
-- =============================================================================

-- Para leer datos desencriptados:
CREATE OR REPLACE FUNCTION decrypt_jsonb(encrypted_data BYTEA, key_name VARCHAR DEFAULT 'master_key')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_key VARCHAR;
  v_decrypted TEXT;
BEGIN
  SELECT key_name INTO v_key FROM encryption_keys 
  WHERE encryption_keys.key_name = decrypt_jsonb.key_name 
  LIMIT 1;
  
  IF v_key IS NULL THEN
    RAISE EXCEPTION 'Encryption key not found: %', key_name;
  END IF;
  
  v_decrypted := pgp_sym_decrypt(encrypted_data, v_key);
  RETURN v_decrypted::JSONB;
END;
$$;

\echo '--- Decrypt function created ---'

-- =============================================================================
-- 8. CREATE ENCRYPT FUNCTIONS (para aplicación)
-- =============================================================================

CREATE OR REPLACE FUNCTION encrypt_jsonb(data JSONB, key_name VARCHAR DEFAULT 'master_key')
RETURNS BYTEA
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_key VARCHAR;
BEGIN
  SELECT encryption_keys.key_name INTO v_key FROM encryption_keys 
  WHERE encryption_keys.key_name = encrypt_jsonb.key_name 
  LIMIT 1;
  
  IF v_key IS NULL THEN
    RAISE EXCEPTION 'Encryption key not found: %', key_name;
  END IF;
  
  RETURN pgp_sym_encrypt(data::TEXT, v_key);
END;
$$;

\echo '--- Encrypt function created ---'

-- =============================================================================
-- 9. AUDIT TABLE PARA ENCRIPTACIÓN
-- =============================================================================

CREATE TABLE IF NOT EXISTS encryption_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR NOT NULL,
  column_name VARCHAR NOT NULL,
  rows_encrypted BIGINT,
  encrypted_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  key_version INT
);

INSERT INTO encryption_audit_log (table_name, column_name, rows_encrypted, key_version)
VALUES 
  ('organizations', 'sso_config', (SELECT COUNT(*) FROM organizations WHERE sso_config_encrypted IS NOT NULL), 1),
  ('audit_log', 'additional_metadata', (SELECT COUNT(*) FROM audit_log WHERE additional_metadata_encrypted IS NOT NULL), 1),
  ('dunning_states', 'retry_schedule', (SELECT COUNT(*) FROM dunning_states WHERE retry_schedule_encrypted IS NOT NULL), 1);

\echo '--- Encryption audit logged ---'

-- =============================================================================
-- 10. TESTING ENCRYPTION
-- =============================================================================

\echo '=== TESTING ENCRYPTION ==='
\echo ''
\echo '-- Ver datos encriptados:';
\echo 'SELECT id, sso_config_encrypted FROM organizations LIMIT 1;'
\echo ''
\echo '-- Desencriptar:';
\echo 'SELECT id, decrypt_jsonb(sso_config_encrypted) as sso_config FROM organizations LIMIT 1;'
\echo ''
\echo '-- Encriptar nuevos datos:';
\echo 'SELECT encrypt_jsonb(jsonb_build_object(''saml_url'', ''https://example.com''));'

-- =============================================================================
-- 11. MIGRATION STRATEGY
-- =============================================================================

\echo ''
\echo '=== MIGRATION STRATEGY FOR APPLICATION ==='
\echo ''
\echo 'Paso 1: Read from encrypted column (transparente):';
\echo '  SELECT decrypt_jsonb(sso_config_encrypted) as sso_config FROM organizations;'
\echo ''
\echo 'Paso 2: Write encrypted data:';
\echo '  UPDATE organizations'
\echo '  SET sso_config_encrypted = encrypt_jsonb(jsonb_build_object(...))'
\echo '  WHERE id = ...;'
\echo ''
\echo 'Paso 3: Una vez migrada la app, OPCIONAL: Drop unencrypted columns'
\echo '  ALTER TABLE organizations DROP COLUMN sso_config;'

-- =============================================================================
-- 12. KEY ROTATION HELPER
-- =============================================================================

CREATE OR REPLACE FUNCTION rotate_encryption_key(
  old_key_name VARCHAR, 
  new_key_name VARCHAR,
  table_name VARCHAR,
  encrypted_column VARCHAR
)
RETURNS TABLE (rows_rotated BIGINT, status VARCHAR)
LANGUAGE plpgsql
AS $$
DECLARE
  v_rows_updated BIGINT := 0;
BEGIN
  -- Placeholder para implementación específica
  RAISE NOTICE 'Key rotation from % to % for %.%', old_key_name, new_key_name, table_name, encrypted_column;
  RAISE NOTICE 'Implement table-specific rotation logic';
  
  RETURN QUERY SELECT 0::BIGINT, 'MANUAL_IMPLEMENTATION_REQUIRED'::VARCHAR;
END;
$$;

\echo '--- Key rotation helper created ---'

COMMIT;

\echo '=== FASE 8 COMPLETED ===';
\echo 'Próximos pasos:';
\echo '1. Actualizar aplicación para usar decrypt_jsonb() en SELECTs';
\echo '2. Actualizar aplicación para usar encrypt_jsonb() en INSERTs/UPDATEs';
\echo '3. Testear desencriptación';
\echo '4. En producción, considerar key rotation strategy';
\echo '5. Ver AUDIT: SELECT * FROM encryption_audit_log;'
