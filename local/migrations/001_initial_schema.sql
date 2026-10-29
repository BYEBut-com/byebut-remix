-- ============================================================================
-- BYEBUT LOCAL-FIRST - INITIAL SCHEMA
-- PostgreSQL 13+ Compatible (No Supabase dependencies)
-- ============================================================================
-- Description:
--   Base schema for local-first deployment
--   Removes Supabase-specific features (auth.users, RLS, triggers)
--   Uses native PostgreSQL features (gen_random_uuid)
-- ============================================================================

-- ============================================================================
-- USERS TABLE
-- Stores parent/guardian accounts (NOT minors)
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL, -- bcrypt hash
    display_name VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT TRUE,
    
    -- Metadata (non-sensitive)
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'es',
    
    CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

COMMENT ON TABLE users IS 'Parent/guardian accounts. Does NOT store minor data.';
COMMENT ON COLUMN users.password_hash IS 'bcrypt hash with cost factor 12';

-- ============================================================================
-- DEVICES TABLE
-- Tracks registered devices in each family
-- ============================================================================
CREATE TABLE IF NOT EXISTS devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Device identification (for relay routing)
    device_id VARCHAR(255) NOT NULL UNIQUE, -- Client-generated stable ID
    device_name VARCHAR(100), -- User-friendly name (e.g., "Juan's Phone")
    device_type VARCHAR(50), -- 'android', 'ios', 'web', 'desktop'
    
    -- Organization support (optional)
    organization_id UUID,
    child_id UUID,
    
    -- Connection metadata
    last_seen_at TIMESTAMPTZ,
    ip_address INET, -- For security logging only
    user_agent TEXT,
    
    -- Registration
    registered_at TIMESTAMPTZ DEFAULT NOW(),
    status TEXT DEFAULT 'active',
    
    CONSTRAINT device_type_valid CHECK (device_type IN ('android', 'ios', 'web', 'desktop'))
);

COMMENT ON TABLE devices IS 'Family devices registered for sync. Does NOT store device activity data.';
COMMENT ON COLUMN devices.device_id IS 'Client-generated stable identifier (UUID or fingerprint)';
COMMENT ON COLUMN devices.last_seen_at IS 'Last WebSocket connection timestamp (for health monitoring)';

-- ============================================================================
-- RELAY_SESSIONS TABLE
-- Tracks active blind relay sessions (metadata only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS relay_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(255) NOT NULL UNIQUE,
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Session metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ, -- Optional TTL
    
    -- Participating devices (JSON array of device_ids)
    device_ids JSONB NOT NULL,
    
    -- Statistics (for monitoring, non-sensitive)
    messages_relayed BIGINT DEFAULT 0,
    bytes_transferred BIGINT DEFAULT 0, -- Encrypted bytes only
    
    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    closed_at TIMESTAMPTZ,
    
    CONSTRAINT device_ids_array CHECK (jsonb_typeof(device_ids) = 'array')
);

COMMENT ON TABLE relay_sessions IS 'Blind relay sessions for E2E encrypted sync. Does NOT store message content.';
COMMENT ON COLUMN relay_sessions.messages_relayed IS 'Count of encrypted messages forwarded (content never logged)';
COMMENT ON COLUMN relay_sessions.bytes_transferred IS 'Total encrypted bytes relayed (payload is opaque)';

-- ============================================================================
-- AUDIT_LOG TABLE
-- Security and compliance logging (metadata only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    
    -- Event details
    event_type VARCHAR(50) NOT NULL, -- 'login', 'logout', 'device_register', 'session_create', etc.
    event_timestamp TIMESTAMPTZ DEFAULT NOW(),
    
    -- Context (non-sensitive metadata)
    ip_address INET,
    user_agent TEXT,
    additional_metadata JSONB,
    
    -- Security
    success BOOLEAN NOT NULL,
    failure_reason TEXT
);

COMMENT ON TABLE audit_log IS 'Security and compliance events. Does NOT log sensitive minor data.';
COMMENT ON COLUMN audit_log.event_type IS 'Authentication and connection events only';

-- ============================================================================
-- SUBSCRIPTIONS TABLE (Optional, for billing)
-- ============================================================================
CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    
    -- Plan details
    plan_type VARCHAR(50) NOT NULL DEFAULT 'free', -- 'free', 'family', 'enterprise'
    status VARCHAR(50) NOT NULL DEFAULT 'trial', -- 'trial', 'active', 'cancelled', 'expired'
    
    -- Billing
    started_at TIMESTAMPTZ DEFAULT NOW(),
    trial_ends_at TIMESTAMPTZ,
    current_period_ends_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    
    -- Limits
    max_devices INTEGER DEFAULT 5,
    
    -- Mercado Pago integration (optional)
    mercadopago_preapproval_plan_id VARCHAR(255),
    mercadopago_preapproval_id VARCHAR(255),
    
    CONSTRAINT plan_type_valid CHECK (plan_type IN ('free', 'family', 'enterprise')),
    CONSTRAINT status_valid CHECK (status IN ('trial', 'active', 'cancelled', 'expired'))
);

COMMENT ON TABLE subscriptions IS 'User subscription plans and billing metadata';

-- ============================================================================
-- ORGANIZATIONS TABLE (Multi-tenancy enterprise)
-- ============================================================================
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'enterprise')),
    industry TEXT,
    size INTEGER DEFAULT 0,
    country TEXT,
    timezone TEXT DEFAULT 'America/Montevideo',
    settings JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE organizations IS 'Organizaciones enterprise para multi-tenancy';
COMMENT ON COLUMN organizations.plan_tier IS 'Plan: free, starter, enterprise';
COMMENT ON COLUMN organizations.settings IS 'Configuración JSON de la organización';

-- ============================================================================
-- ORGANIZATION_MEMBERS TABLE
-- ============================================================================
CREATE TYPE org_role AS ENUM ('owner', 'admin', 'member');

CREATE TABLE IF NOT EXISTS organization_members (
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role org_role NOT NULL DEFAULT 'member',
    invited_at TIMESTAMPTZ DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    PRIMARY KEY (org_id, user_id)
);

COMMENT ON TABLE organization_members IS 'Miembros de organizaciones enterprise';
COMMENT ON COLUMN organization_members.role IS 'Rol: owner, admin, member';
COMMENT ON COLUMN organization_members.accepted_at IS 'Fecha en que el usuario aceptó la invitación';

-- ============================================================================
-- FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to users
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Apply updated_at trigger to organizations
CREATE TRIGGER update_organizations_updated_at
    BEFORE UPDATE ON organizations
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Cleanup expired sessions (scheduled job)
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    UPDATE relay_sessions
    SET is_active = FALSE, closed_at = NOW()
    WHERE is_active = TRUE
      AND expires_at IS NOT NULL
      AND expires_at < NOW();
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_expired_sessions IS 'Marks expired relay sessions as inactive. Run periodically via cron.';

-- ============================================================================
-- END OF MIGRATION 001
-- ============================================================================
