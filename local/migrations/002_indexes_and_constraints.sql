-- ============================================================================
-- BYEBUT LOCAL-FIRST - INDEXES AND CONSTRAINTS
-- PostgreSQL 13+ Compatible
-- ============================================================================
-- Description:
--   Performance indexes and additional constraints
--   Optimized for queries under 50ms on most common operations
-- ============================================================================

-- ============================================================================
-- USERS INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);

-- ============================================================================
-- DEVICES INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_devices_owner ON devices(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_devices_active ON devices(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_devices_registered_at ON devices(registered_at DESC);
CREATE INDEX IF NOT EXISTS idx_devices_organization ON devices(organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_devices_device_id ON devices(device_id);

-- ============================================================================
-- RELAY_SESSIONS INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_relay_sessions_owner ON relay_sessions(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_relay_sessions_active ON relay_sessions(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_relay_sessions_expires ON relay_sessions(expires_at) WHERE expires_at IS NOT NULL AND is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_relay_sessions_session_id ON relay_sessions(session_id);

-- ============================================================================
-- AUDIT_LOG INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_audit_log_user ON audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_event_type ON audit_log(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_log_user_timestamp ON audit_log(user_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_device ON audit_log(device_id) WHERE device_id IS NOT NULL;

-- ============================================================================
-- SUBSCRIPTIONS INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status_active ON subscriptions(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_type ON subscriptions(plan_type);
CREATE INDEX IF NOT EXISTS idx_subscriptions_trial_ends ON subscriptions(trial_ends_at) WHERE trial_ends_at IS NOT NULL;

-- ============================================================================
-- ORGANIZATIONS INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_tier ON organizations(plan_tier);
CREATE INDEX IF NOT EXISTS idx_organizations_is_active ON organizations(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_organizations_created_at ON organizations(created_at DESC);

-- ============================================================================
-- ORGANIZATION_MEMBERS INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_role ON organization_members(role);
CREATE INDEX IF NOT EXISTS idx_org_members_accepted ON organization_members(accepted_at) WHERE accepted_at IS NOT NULL;

-- ============================================================================
-- FOREIGN KEY CONSTRAINTS (Additional)
-- ============================================================================

-- Add foreign key for devices.organization_id if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_name = 'devices' AND constraint_name = 'devices_organization_id_fkey'
    ) THEN
        ALTER TABLE devices 
        ADD CONSTRAINT devices_organization_id_fkey 
        FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL;
    END IF;
END $$;

-- ============================================================================
-- COMPOSITE INDEXES (Common query patterns)
-- ============================================================================

-- Users + Active filter (common for auth checks)
CREATE INDEX IF NOT EXISTS idx_users_active_email ON users(email, is_active) WHERE is_active = TRUE;

-- Devices + Owner + Status (common for device listing)
CREATE INDEX IF NOT EXISTS idx_devices_owner_status ON devices(owner_user_id, status) WHERE status = 'active';

-- Audit log queries by user with time range
CREATE INDEX IF NOT EXISTS idx_audit_log_user_time_range ON audit_log(user_id, event_timestamp DESC);

-- Subscriptions active with trial ending soon
CREATE INDEX IF NOT EXISTS idx_subscriptions_active_trial ON subscriptions(status, trial_ends_at) 
WHERE status = 'trial' AND trial_ends_at IS NOT NULL;

-- ============================================================================
-- DATA RETENTION COMMENTS (Compliance)
-- ============================================================================
COMMENT ON TABLE audit_log IS
  'Security and compliance events. Retention: 7 años (audit trail). '
  'GDPR Art.5(e) / Uruguay Ley 18.331. Does NOT log sensitive minor data.';

COMMENT ON TABLE relay_sessions IS
  'Blind relay sessions for E2E encrypted sync. Retention: 30 días después de cerrarse. '
  'Does NOT store message content.';

COMMENT ON TABLE devices IS
  'Family devices registered for sync. Retention: Indefinite mientras esté activo. '
  'Does NOT store device activity data.';

-- ============================================================================
-- END OF MIGRATION 002
-- ============================================================================
