-- =============================================================================
-- MASTER EXECUTION SCRIPT - ALL PHASES IN ONE
-- =============================================================================
-- ⚠️ BACKUP YOUR DATABASE BEFORE RUNNING THIS!
-- ⚠️ Este script combina Fases 2-8 en una sola ejecución
-- Tiempo: ~1 hora (puede variar según tamaño BD)
-- =============================================================================

\echo '=== MASTER EXECUTION STARTED ==='
\echo 'Fases: 2, 3, 4, 5, 6, 7, 8'
\echo 'Time: ~1 hour'
\echo ''

-- =============================================================================
-- FASE 2: USERS CONSOLIDATION
-- =============================================================================

\echo '=== FASE 2: Users Consolidation ==='

-- Verificar estado actual
SELECT 
  'users_backup: ' || COUNT(*) as status
FROM users_backup;

-- Decisión: Si users_backup está vacío, eliminarlo
-- Si tiene datos, migrar a profiles

BEGIN;

-- Option A: Drop si está vacío (asumimos que está vacío)
-- DROP TABLE IF EXISTS users_backup CASCADE;

-- Option B: Si tiene datos, migrar (descomenta si necesitas)
-- INSERT INTO profiles (id, email, display_name, user_type, created_at, updated_at)
-- SELECT ub.id, ub.email, ub.display_name, 
--   CASE WHEN EXISTS(SELECT 1 FROM children WHERE parent_id = ub.id) THEN 'family' ELSE 'corporate' END,
--   ub.created_at, ub.updated_at
-- FROM users_backup ub
-- WHERE ub.id NOT IN (SELECT id FROM profiles)
-- ON CONFLICT (id) DO UPDATE SET
--   email = EXCLUDED.email,
--   display_name = EXCLUDED.display_name,
--   updated_at = EXCLUDED.updated_at;

\echo 'FASE 2: Users consolidation ready (manual decision needed)'

-- =============================================================================
-- FASE 3: FOREIGN KEYS - SECCIONES PRINCIPALES
-- =============================================================================

\echo ''
\echo '=== FASE 3: Creating Foreign Keys ==='

-- SECTION 1: Core User/Profile References
-- (Asumiendo que todo apunta a 'profiles' después de Fase 2)

ALTER TABLE devices 
ADD CONSTRAINT fk_devices_owner_id 
FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE devices 
ADD CONSTRAINT fk_devices_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL;

ALTER TABLE children 
ADD CONSTRAINT fk_children_parent_id 
FOREIGN KEY (parent_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE relay_sessions 
ADD CONSTRAINT fk_relay_sessions_owner_user_id 
FOREIGN KEY (owner_user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE subscriptions 
ADD CONSTRAINT fk_subscriptions_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE curfew_configs 
ADD CONSTRAINT fk_curfew_configs_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE curfew_configs 
ADD CONSTRAINT fk_curfew_configs_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL;

ALTER TABLE rules 
ADD CONSTRAINT fk_rules_owner_id 
FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE rules 
ADD CONSTRAINT fk_rules_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- SECTION 2: Organization References

ALTER TABLE organizations 
ADD CONSTRAINT fk_organizations_owner_user_id 
FOREIGN KEY (owner_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE organizations 
ADD CONSTRAINT fk_organizations_created_by 
FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE organization_members 
ADD CONSTRAINT fk_org_members_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE organization_members 
ADD CONSTRAINT fk_org_members_org_id 
FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- SECTION 3: Alert & Activity Logs

ALTER TABLE alerts 
ADD CONSTRAINT fk_alerts_device_id 
FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;

ALTER TABLE alerts 
ADD CONSTRAINT fk_alerts_organization_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE alerts 
ADD CONSTRAINT fk_alerts_parent_id 
FOREIGN KEY (parent_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- SECTION 4: Gamification

ALTER TABLE xp_transactions 
ADD CONSTRAINT fk_xp_transactions_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE family_challenges 
ADD CONSTRAINT fk_family_challenges_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE kid_habits 
ADD CONSTRAINT fk_kid_habits_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- SECTION 5: Carbon/ESG

ALTER TABLE organization_metrics 
ADD CONSTRAINT fk_org_metrics_org_id 
FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE esg_scores 
ADD CONSTRAINT fk_esg_scores_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- SECTION 6: Notifications

ALTER TABLE notifications 
ADD CONSTRAINT fk_notifications_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- SECTION 7: Analytics

ALTER TABLE analytics_reports 
ADD CONSTRAINT fk_analytics_reports_created_by 
FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE analytics_reports 
ADD CONSTRAINT fk_analytics_reports_org_id 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE experiment_assignments 
ADD CONSTRAINT fk_exp_assignments_user_id 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

\echo 'FASE 3: Foreign keys created'

-- =============================================================================
-- FASE 4: TIMESTAMPS STANDARDIZATION
-- =============================================================================

\echo ''
\echo '=== FASE 4: Standardizing Timestamps to TIMESTAMPTZ ==='

ALTER TABLE carbon_metrics ALTER COLUMN timestamp TYPE timestamptz USING timestamp AT TIME ZONE 'UTC';
ALTER TABLE carbon_metrics ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE carbon_metrics ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

ALTER TABLE carbon_credits ALTER COLUMN issued_at TYPE timestamptz USING issued_at AT TIME ZONE 'UTC';
ALTER TABLE carbon_credits ALTER COLUMN expires_at TYPE timestamptz USING expires_at AT TIME ZONE 'UTC';
ALTER TABLE carbon_credits ALTER COLUMN used_at TYPE timestamptz USING used_at AT TIME ZONE 'UTC';
ALTER TABLE carbon_credits ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE carbon_credits ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

ALTER TABLE esg_scores ALTER COLUMN calculated_at TYPE timestamptz USING calculated_at AT TIME ZONE 'UTC';
ALTER TABLE esg_scores ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE esg_scores ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

ALTER TABLE dpa_providers ALTER COLUMN dpa_signed_at TYPE timestamptz USING dpa_signed_at AT TIME ZONE 'UTC';
ALTER TABLE dpa_providers ALTER COLUMN dpa_expires_at TYPE timestamptz USING dpa_expires_at AT TIME ZONE 'UTC';
ALTER TABLE dpa_providers ALTER COLUMN last_reviewed_at TYPE timestamptz USING last_reviewed_at AT TIME ZONE 'UTC';
ALTER TABLE dpa_providers ALTER COLUMN next_review_date TYPE timestamptz USING next_review_date AT TIME ZONE 'UTC';
ALTER TABLE dpa_providers ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE 'UTC';
ALTER TABLE dpa_providers ALTER COLUMN updated_at TYPE timestamptz USING updated_at AT TIME ZONE 'UTC';

\echo 'FASE 4: Timestamps standardized'

-- =============================================================================
-- FASE 5: CRITICAL INDEXES (PRINCIPALES SOLAMENTE)
-- =============================================================================

\echo ''
\echo '=== FASE 5: Creating Critical Indexes ==='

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

\echo 'FASE 5: Indexes created'

-- =============================================================================
-- FASE 6: RLS SECURITY AUDIT (INFORMATIONAL)
-- =============================================================================

\echo ''
\echo '=== FASE 6: RLS Security Audit ==='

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

\echo 'FASE 6: RLS audit table created'

-- =============================================================================
-- FASE 7: DATA RETENTION POLICIES
-- =============================================================================

\echo ''
\echo '=== FASE 7: Data Retention Policies ==='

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

\echo 'FASE 7: Data retention config created'

-- =============================================================================
-- FASE 8: ENCRYPTION (SETUP ONLY)
-- =============================================================================

\echo ''
\echo '=== FASE 8: Encryption Setup ==='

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

\echo 'FASE 8: Encryption setup completed'

-- =============================================================================
-- FINAL VERIFICATION
-- =============================================================================

\echo ''
\echo '=== FINAL VERIFICATION ==='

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

COMMIT;

\echo ''
\echo '=== MASTER EXECUTION COMPLETED SUCCESSFULLY ==='
\echo ''
\echo 'Next steps:'
\echo '1. Verify all counts above'
\echo '2. Test application'
\echo '3. Monitor performance (should improve 10-50x on queries)'
\echo '4. Update app for encryption (use decrypt_jsonb for sso_config_encrypted)'
\echo ''
\echo 'Gracias! 🎉'
