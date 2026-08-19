-- =============================================================================
-- MASTER EXECUTION SCRIPT - FASES 5-8 ONLY (Continuación)
-- =============================================================================
-- Este script ejecuta solo Fases 5-8 después de manejar vistas y datos huérfanos
-- Asume que Fases 2-4 ya fueron ejecutadas (o manejadas manualmente)
-- =============================================================================

-- =============================================================================
-- FASE 5: CRITICAL INDEXES (PRINCIPALES SOLAMENTE)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_id ON xp_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_user_created ON xp_transactions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_date ON screen_time_logs(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_date ON screen_time_logs(date DESC);

CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_date ON engagement_logs(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_engagement_logs_date ON engagement_logs(date DESC);

CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_timestamp ON carbon_metrics(organization_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_timestamp ON carbon_metrics(timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_reports_org_id ON analytics_reports(organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_analytics_reports_created_at ON analytics_reports(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read) WHERE read = false;

CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON audit_log(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_log_event_type ON audit_log(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(event_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);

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
VALUES ('profiles', 'Profiles are viewable by owner', 'owner', true, false, 'Users can only see own profile');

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

SELECT 'Foreign Keys Created' as check_type, COUNT(*) as count
FROM information_schema.key_column_usage
WHERE table_schema = 'public' AND foreign_table_name IS NOT NULL
UNION ALL
SELECT 'Indexes Created', COUNT(*)
FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
UNION ALL
SELECT 'Data Retention Configs', COUNT(*)
FROM data_retention_config
UNION ALL
SELECT 'Encryption Keys', COUNT(*)
FROM encryption_keys;
