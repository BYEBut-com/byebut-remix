-- ByeBut Remix - Initial Database Schema
-- PostgreSQL / Supabase compatible
-- 
-- PRIVACY PRINCIPLE:
-- This schema stores ONLY authentication and connection metadata.
-- Sensitive data about minors (activity, browsing, apps, sentiment)
-- is stored locally on family devices, NOT in this database.
--
-- Created: 2026-07-22
-- Version: 1.0

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- USERS TABLE
-- Stores parent/guardian accounts (NOT minors)
-- =============================================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL, -- bcrypt hash
    display_name VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT TRUE,
    
    -- Metadata (non-sensitive)
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'es',
    
    CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_active ON users(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE users IS 'Parent/guardian accounts. Does NOT store minor data.';
COMMENT ON COLUMN users.password_hash IS 'bcrypt hash with cost factor 12';

-- =============================================================================
-- DEVICES TABLE
-- Tracks registered devices in each family
-- =============================================================================
CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Device identification (for relay routing)
    device_id VARCHAR(255) NOT NULL UNIQUE, -- Client-generated stable ID
    device_name VARCHAR(100), -- User-friendly name (e.g., "Juan's Phone")
    device_type VARCHAR(50), -- 'android', 'ios', 'web', 'desktop'
    
    -- Connection metadata
    last_seen_at TIMESTAMP WITH TIME ZONE,
    ip_address INET, -- For security logging only
    user_agent TEXT,
    
    -- Registration
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE,
    
    CONSTRAINT device_type_valid CHECK (device_type IN ('android', 'ios', 'web', 'desktop'))
);

CREATE INDEX idx_devices_owner ON devices(owner_user_id);
CREATE INDEX idx_devices_active ON devices(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_devices_last_seen ON devices(last_seen_at DESC);

COMMENT ON TABLE devices IS 'Family devices registered for sync. Does NOT store device activity data.';
COMMENT ON COLUMN devices.device_id IS 'Client-generated stable identifier (UUID or fingerprint)';
COMMENT ON COLUMN devices.last_seen_at IS 'Last WebSocket connection timestamp (for health monitoring)';

-- =============================================================================
-- RELAY_SESSIONS TABLE
-- Tracks active blind relay sessions (metadata only)
-- =============================================================================
CREATE TABLE relay_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(255) NOT NULL UNIQUE,
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Session metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE, -- Optional TTL
    
    -- Participating devices (JSON array of device_ids)
    device_ids JSONB NOT NULL,
    
    -- Statistics (for monitoring, non-sensitive)
    messages_relayed BIGINT DEFAULT 0,
    bytes_transferred BIGINT DEFAULT 0, -- Encrypted bytes only
    
    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    closed_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT device_ids_array CHECK (jsonb_typeof(device_ids) = 'array')
);

CREATE INDEX idx_relay_sessions_owner ON relay_sessions(owner_user_id);
CREATE INDEX idx_relay_sessions_active ON relay_sessions(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_relay_sessions_expires ON relay_sessions(expires_at) WHERE expires_at IS NOT NULL;

COMMENT ON TABLE relay_sessions IS 'Blind relay sessions for E2E encrypted sync. Does NOT store message content.';
COMMENT ON COLUMN relay_sessions.messages_relayed IS 'Count of encrypted messages forwarded (content never logged)';
COMMENT ON COLUMN relay_sessions.bytes_transferred IS 'Total encrypted bytes relayed (payload is opaque)';

-- =============================================================================
-- AUDIT_LOG TABLE
-- Security and compliance logging (metadata only)
-- =============================================================================
CREATE TABLE audit_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    
    -- Event details
    event_type VARCHAR(50) NOT NULL, -- 'login', 'logout', 'device_register', 'session_create', etc.
    event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Context (non-sensitive metadata)
    ip_address INET,
    user_agent TEXT,
    additional_metadata JSONB,
    
    -- Security
    success BOOLEAN NOT NULL,
    failure_reason TEXT
);

CREATE INDEX idx_audit_log_user ON audit_log(user_id);
CREATE INDEX idx_audit_log_timestamp ON audit_log(event_timestamp DESC);
CREATE INDEX idx_audit_log_event_type ON audit_log(event_type);

COMMENT ON TABLE audit_log IS 'Security and compliance events. Does NOT log sensitive minor data.';
COMMENT ON COLUMN audit_log.event_type IS 'Authentication and connection events only';

-- =============================================================================
-- SUBSCRIPTIONS TABLE (Optional, for billing)
-- =============================================================================
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    
    -- Plan details
    plan_type VARCHAR(50) NOT NULL DEFAULT 'free', -- 'free', 'family', 'enterprise'
    status VARCHAR(50) NOT NULL DEFAULT 'trial', -- 'trial', 'active', 'cancelled', 'expired'
    
    -- Billing
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    trial_ends_at TIMESTAMP WITH TIME ZONE,
    current_period_ends_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    
    -- Limits
    max_devices INTEGER DEFAULT 5,
    
    CONSTRAINT plan_type_valid CHECK (plan_type IN ('free', 'family', 'enterprise')),
    CONSTRAINT status_valid CHECK (status IN ('trial', 'active', 'cancelled', 'expired'))
);

CREATE INDEX idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);

COMMENT ON TABLE subscriptions IS 'User subscription plans and billing metadata';

-- =============================================================================
-- FUNCTIONS AND TRIGGERS
-- =============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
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

-- =============================================================================
-- SECURITY POLICIES (Row Level Security)
-- =============================================================================

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- Users can only see their own data
CREATE POLICY users_select_own ON users
    FOR SELECT
    USING (id = current_setting('app.user_id', TRUE)::UUID);

CREATE POLICY devices_select_own ON devices
    FOR SELECT
    USING (owner_user_id = current_setting('app.user_id', TRUE)::UUID);

CREATE POLICY relay_sessions_select_own ON relay_sessions
    FOR SELECT
    USING (owner_user_id = current_setting('app.user_id', TRUE)::UUID);

CREATE POLICY subscriptions_select_own ON subscriptions
    FOR SELECT
    USING (user_id = current_setting('app.user_id', TRUE)::UUID);

-- =============================================================================
-- SEED DATA (Development only)
-- =============================================================================

-- Example user (password: "demo123" - bcrypt hash with cost 12)
-- In production, this is created via signup API with proper validation
-- INSERT INTO users (email, password_hash, display_name, timezone, language)
-- VALUES (
--     'demo@byebut.local',
--     '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5NU7kQ6/TrNiq',
--     'Demo Parent',
--     'America/Montevideo',
--     'es'
-- );

-- =============================================================================
-- NOTES FOR DEVELOPERS
-- =============================================================================

-- 1. PRIVACY BY DESIGN:
--    This schema deliberately does NOT include tables for:
--    - App usage logs
--    - Browsing history
--    - Screen time data
--    - Sentiment analysis results
--    - Curfew violations
--    Those are stored LOCALLY on devices, not in this database.

-- 2. BLIND RELAY:
--    The relay_sessions table only tracks metadata (device_ids, message count).
--    Actual message payloads are never stored - they flow through WebSockets
--    in real-time and are E2E encrypted.

-- 3. COMPLIANCE:
--    - GDPR Art. 25: Privacy by design (data minimization)
--    - GDPR Art. 8: Parental consent (only parents register, not minors)
--    - COPPA: No PII collection from children under 13
--    - Uruguay Ley 18.331: Protection of personal data

-- 4. DEPLOYMENT:
--    - Supabase: Use their RLS and auth system
--    - Railway/Render: Standard PostgreSQL 14+
--    - Docker: Use postgres:14-alpine for local dev

-- 5. MIGRATIONS:
--    Use a tool like sqlx-cli, Diesel migrations, or Supabase migrations:
--    $ sqlx migrate run (Rust)
--    $ diesel migration run (Rust alternative)
--    $ supabase db push (Supabase)
