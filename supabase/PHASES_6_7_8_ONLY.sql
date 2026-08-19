-- =============================================================================
-- FASES 6-8 ONLY (RLS, DATA RETENTION, ENCRYPTION)
-- =============================================================================
-- Este script ejecuta solo las fases faltantes
-- =============================================================================

-- =============================================================================
-- FASE 6: RLS SECURITY AUDIT (INFORMATIONAL)
-- =============================================================================

CREATE TABLE IF NOT EXISTS rls_security_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR NOT NULL,
  policy_name VARCHAR NOT NULL,
  security_level VARCHAR NOT NULL,
  uses_auth_uid BOOLEAN,
  uses_app_user_id BOOLEAN,
  reasoning TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO rls_security_decisions (table_name, policy_name, security_level, uses_auth_uid, uses_app_user_id, reasoning)
VALUES ('profiles', 'Profiles are viewable by owner', 'owner', true, false, 'Users can only see own profile')
ON CONFLICT DO NOTHING;

-- =============================================================================
-- FASE 7: DATA RETENTION POLICIES
-- =============================================================================

CREATE TABLE IF NOT EXISTS data_retention_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR NOT NULL UNIQUE,
  retention_days INT NOT NULL,
  retention_reason VARCHAR,
  auto_delete_enabled BOOLEAN DEFAULT true,
  last_cleanup_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO data_retention_config (table_name, retention_days, retention_reason, auto_delete_enabled)
VALUES 
  ('audit_log', 7*365, 'COMPLIANCE', true),
  ('activity_logs', 90, 'PRIVACY', true),
  ('analytics_reports', 365, 'PERFORMANCE', true),
  ('verification_codes', 1, 'SECURITY', true),
  ('malware_scan_logs', 730, 'SECURITY', true)
ON CONFLICT (table_name) DO NOTHING;

-- =============================================================================
-- FASE 8: ENCRYPTION (SETUP ONLY)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS encryption_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name VARCHAR NOT NULL UNIQUE,
  encryption_algorithm VARCHAR DEFAULT 'AES-256',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO encryption_keys (key_name)
VALUES ('master_key')
ON CONFLICT (key_name) DO NOTHING;

-- Agregar columna encriptada para organizations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS sso_config_encrypted BYTEA;

-- Encriptar datos existentes
UPDATE organizations 
SET sso_config_encrypted = pgp_sym_encrypt(
  COALESCE(sso_config::TEXT, '{}'), 
  'master_key'
)
WHERE sso_config IS NOT NULL 
  AND sso_config_encrypted IS NULL;

-- =============================================================================
-- FINAL VERIFICATION
-- =============================================================================

SELECT 'RLS Security Decisions' as check_type, COUNT(*) as count
FROM rls_security_decisions
UNION ALL
SELECT 'Data Retention Configs', COUNT(*)
FROM data_retention_config
UNION ALL
SELECT 'Encryption Keys', COUNT(*)
FROM encryption_keys;
