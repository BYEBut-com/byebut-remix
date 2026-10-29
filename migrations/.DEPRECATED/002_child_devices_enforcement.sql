-- ByeBut Remix - Child Devices and Enforcement
-- PostgreSQL / Supabase compatible
--
-- This migration adds support for child device management and enforcement rules.
-- Child devices are devices owned by minors that parents can control.
--
-- Created: 2026-07-28
-- Version: 2.0

-- =============================================================================
-- CHILD_DEVICES TABLE
-- Stores devices owned by minors (children) that parents can control
-- =============================================================================
CREATE TABLE child_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    parent_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Device identification
    device_id VARCHAR(255) NOT NULL UNIQUE, -- Client-generated stable ID (UUID)
    device_name VARCHAR(100) NOT NULL,
    platform VARCHAR(50) NOT NULL, -- 'windows', 'mac', 'android', 'ios'
    
    -- Authentication
    device_token_hash VARCHAR(255) NOT NULL, -- Hash of the device agent JWT token
    
    -- Registration
    registration_code VARCHAR(20) UNIQUE, -- Code for linking in dashboard
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    linked_at TIMESTAMP WITH TIME ZONE, -- When parent links device in dashboard
    
    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    last_heartbeat_at TIMESTAMP WITH TIME ZONE,
    heartbeat_interval_seconds INTEGER DEFAULT 30,
    
    -- Enforcement state
    enforcement_status VARCHAR(20) DEFAULT 'active' CHECK (enforcement_status IN ('active', 'paused')),
    last_enforcement_update TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Metadata
    os_version VARCHAR(50),
    agent_version VARCHAR(20),
    
    CONSTRAINT platform_valid CHECK (platform IN ('windows', 'mac', 'android', 'ios'))
);

CREATE INDEX idx_child_devices_parent ON child_devices(parent_user_id);
CREATE INDEX idx_child_devices_registration_code ON child_devices(registration_code);
CREATE INDEX idx_child_devices_last_heartbeat ON child_devices(last_heartbeat_at DESC);
CREATE INDEX idx_child_devices_active ON child_devices(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE child_devices IS 'Devices owned by minors that parents can control via enforcement rules';
COMMENT ON COLUMN child_devices.device_id IS 'Client-generated stable identifier (UUID)';
COMMENT ON COLUMN child_devices.device_token_hash IS 'Hash of the device agent JWT token for authentication';
COMMENT ON COLUMN child_devices.registration_code IS '6-digit code for linking device in parent dashboard';
COMMENT ON COLUMN child_devices.enforcement_status IS 'Current enforcement state: active (internet allowed) or paused (internet blocked)';
COMMENT ON COLUMN child_devices.last_heartbeat_at IS 'Last time the device agent reported its status';

-- =============================================================================
-- ENFORCEMENT_RULES TABLE
-- Stores enforcement rules for each child device
-- =============================================================================
CREATE TABLE enforcement_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    
    -- Rules
    block_all BOOLEAN DEFAULT FALSE,
    allowed_domains JSONB, -- Array of allowed domains when not blocking all
    blocked_domains JSONB, -- Array of blocked domains when not blocking all
    
    -- Schedule (optional for future use)
    schedule_enabled BOOLEAN DEFAULT FALSE,
    schedule_rules JSONB, -- Schedule rules for time-based enforcement
    
    -- Metadata
    created_by VARCHAR(100) DEFAULT 'parent',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_enforcement_rules_device ON enforcement_rules(child_device_id);

COMMENT ON TABLE enforcement_rules IS 'Enforcement rules for child devices (DNS filtering, domain blocking)';
COMMENT ON COLUMN enforcement_rules.block_all IS 'If true, blocks all internet access';
COMMENT ON COLUMN enforcement_rules.allowed_domains IS 'Array of domains allowed when block_all is false';
COMMENT ON COLUMN enforcement_rules.blocked_domains IS 'Array of domains blocked when block_all is false';

-- =============================================================================
-- FUNCTIONS AND TRIGGERS
-- =============================================================================

-- Auto-update updated_at timestamp for enforcement_rules
CREATE OR REPLACE FUNCTION update_enforcement_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_enforcement_rules_updated_at
    BEFORE UPDATE ON enforcement_rules
    FOR EACH ROW
    EXECUTE FUNCTION update_enforcement_rules_updated_at();

-- Auto-update last_enforcement_update when enforcement_status changes
CREATE OR REPLACE FUNCTION update_last_enforcement_update()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.enforcement_status IS DISTINCT FROM NEW.enforcement_status THEN
        NEW.last_enforcement_update = NOW();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_child_devices_last_enforcement_update
    BEFORE UPDATE ON child_devices
    FOR EACH ROW
    EXECUTE FUNCTION update_last_enforcement_update();

-- Function to generate registration code
CREATE OR REPLACE FUNCTION generate_registration_code()
RETURNS VARCHAR(20) AS $$
DECLARE
    code VARCHAR(20);
    chars VARCHAR := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    i INTEGER;
BEGIN
    code := '';
    FOR i IN 1..6 LOOP
        code := code || substr(chars, floor(random() * length(chars) + 1)::INTEGER, 1);
    END LOOP;
    RETURN code;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-generate registration code on insert
CREATE OR REPLACE FUNCTION auto_generate_registration_code()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.registration_code IS NULL THEN
        NEW.registration_code := generate_registration_code();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_auto_generate_registration_code
    BEFORE INSERT ON child_devices
    FOR EACH ROW
    EXECUTE FUNCTION auto_generate_registration_code();

-- Function to check if device is considered offline (no heartbeat for 5 minutes)
CREATE OR REPLACE FUNCTION is_device_offline(last_heartbeat TIMESTAMP WITH TIME ZONE)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN last_heartbeat IS NULL OR (NOW() - last_heartbeat) > INTERVAL '5 minutes';
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- SECURITY POLICIES (Row Level Security)
-- =============================================================================

-- Enable RLS on child_devices
ALTER TABLE child_devices ENABLE ROW LEVEL SECURITY;

-- Parents can only see their own child devices
CREATE POLICY child_devices_select_own ON child_devices
    FOR SELECT
    USING (parent_user_id = current_setting('app.user_id', TRUE)::UUID);

-- Parents can insert their own child devices
CREATE POLICY child_devices_insert_own ON child_devices
    FOR INSERT
    WITH CHECK (parent_user_id = current_setting('app.user_id', TRUE)::UUID);

-- Parents can update their own child devices
CREATE POLICY child_devices_update_own ON child_devices
    FOR UPDATE
    USING (parent_user_id = current_setting('app.user_id', TRUE)::UUID)
    WITH CHECK (parent_user_id = current_setting('app.user_id', TRUE)::UUID);

-- Parents can delete their own child devices
CREATE POLICY child_devices_delete_own ON child_devices
    FOR DELETE
    USING (parent_user_id = current_setting('app.user_id', TRUE)::UUID);

-- Enable RLS on enforcement_rules
ALTER TABLE enforcement_rules ENABLE ROW LEVEL SECURITY;

-- Parents can only see enforcement rules for their child devices
CREATE POLICY enforcement_rules_select_own ON enforcement_rules
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = enforcement_rules.child_device_id 
            AND child_devices.parent_user_id = current_setting('app.user_id', TRUE)::UUID
        )
    );

-- Parents can insert enforcement rules for their child devices
CREATE POLICY enforcement_rules_insert_own ON enforcement_rules
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = enforcement_rules.child_device_id 
            AND child_devices.parent_user_id = current_setting('app.user_id', TRUE)::UUID
        )
    );

-- Parents can update enforcement rules for their child devices
CREATE POLICY enforcement_rules_update_own ON enforcement_rules
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = enforcement_rules.child_device_id 
            AND child_devices.parent_user_id = current_setting('app.user_id', TRUE)::UUID
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM child_devices 
            WHERE child_devices.id = enforcement_rules.child_device_id 
            AND child_devices.parent_user_id = current_setting('app.user_id', TRUE)::UUID
        )
    );

-- =============================================================================
-- VIEWS
-- =============================================================================

-- View for child devices with enforcement status
CREATE OR REPLACE VIEW child_devices_with_enforcement AS
SELECT 
    cd.id,
    cd.parent_user_id,
    cd.device_id,
    cd.device_name,
    cd.platform,
    cd.registration_code,
    cd.registered_at,
    cd.linked_at,
    cd.is_active,
    cd.last_heartbeat_at,
    cd.enforcement_status,
    cd.last_enforcement_update,
    cd.os_version,
    cd.agent_version,
    er.block_all,
    er.allowed_domains,
    er.blocked_domains,
    CASE 
        WHEN is_device_offline(cd.last_heartbeat_at) THEN 'offline'
        WHEN cd.enforcement_status = 'paused' THEN 'paused'
        ELSE 'active'
    END as effective_status
FROM child_devices cd
LEFT JOIN enforcement_rules er ON er.child_device_id = cd.id
WHERE cd.is_active = TRUE;

COMMENT ON VIEW child_devices_with_enforcement IS 'Child devices with their enforcement rules and effective status';

-- =============================================================================
-- SEED DATA (Development only)
-- =============================================================================

-- Example child device (for testing)
-- INSERT INTO child_devices (parent_user_id, device_id, device_name, platform, device_token_hash)
-- VALUES (
--     (SELECT id FROM users WHERE email = 'demo@byebut.local' LIMIT 1),
--     'demo-child-device-001',
--     'iPad de Juan',
--     'ios',
--     '$2b$12$demo_hash_placeholder'
-- );
