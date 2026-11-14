-- =============================================================================
-- ByeBut Remix - Extension Tables for Backend Operations
-- Version: 2.0
-- =============================================================================
-- Ejecutar DESPUÉS de 001_initial_schema.sql en Supabase SQL Editor
-- =============================================================================

-- =============================================================================
-- ORGANIZATIONS TABLE
-- Enterprise/B2B organizations
-- =============================================================================
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    industry VARCHAR(100) DEFAULT 'other',
    size INTEGER DEFAULT 1,
    country VARCHAR(10) DEFAULT 'UY',
    timezone VARCHAR(50) DEFAULT 'America/Montevideo',
    settings JSONB DEFAULT '{}'::jsonb,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT org_name_length CHECK (char_length(name) >= 2)
);

CREATE INDEX IF NOT EXISTS idx_organizations_owner ON organizations(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_organizations_active ON organizations(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE organizations IS 'Enterprise/B2B organizations created by users';
COMMENT ON COLUMN organizations.settings IS 'JSON config: allowed_domains, features, compliance_settings';

-- =============================================================================
-- CURFEW_CONFIGS TABLE
-- Store curfew configurations per user/device
-- =============================================================================
CREATE TABLE IF NOT EXISTS curfew_configs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    
    -- Curfew schedule
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    weekday_start TIME NOT NULL DEFAULT '22:00',
    weekday_end TIME NOT NULL DEFAULT '07:00',
    weekend_start TIME NOT NULL DEFAULT '23:00',
    weekend_end TIME NOT NULL DEFAULT '09:00',
    
    -- Options
    is_active BOOLEAN DEFAULT TRUE,
    strict_mode BOOLEAN DEFAULT FALSE,
    grace_period_minutes INTEGER DEFAULT 5,
    allowed_apps JSONB DEFAULT '[]'::jsonb,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_time_range CHECK (weekday_start != weekday_end)
);

CREATE INDEX IF NOT EXISTS idx_curfew_user ON curfew_configs(user_id);
CREATE INDEX IF NOT EXISTS idx_curfew_active ON curfew_configs(is_active) WHERE is_active = TRUE;

COMMENT ON TABLE curfew_configs IS 'Curfew schedules per user/device';
COMMENT ON COLUMN curfew_configs.allowed_apps IS 'List of app IDs allowed during curfew';

-- =============================================================================
-- XP_TRANSACTIONS TABLE
-- Gamification / XP points ledger
-- =============================================================================
CREATE TABLE IF NOT EXISTS xp_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Transaction details
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reason VARCHAR(100) NOT NULL,
    category VARCHAR(50) DEFAULT 'general',
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    
    CONSTRAINT positive_amount CHECK (amount > 0),
    CONSTRAINT valid_category CHECK (category IN ('general', 'habit', 'curfew', 'achievement', 'streak', 'bonus', 'penalty'))
);

CREATE INDEX IF NOT EXISTS idx_xp_user ON xp_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_xp_created ON xp_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_category ON xp_transactions(category);

COMMENT ON TABLE xp_transactions IS 'Gamification XP points ledger (immutable log)';

-- =============================================================================
-- TRIGGERS: Auto-update updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_organizations_updated_at ON organizations;
CREATE TRIGGER update_organizations_updated_at
    BEFORE UPDATE ON organizations
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_curfew_configs_updated_at ON curfew_configs;
CREATE TRIGGER update_curfew_configs_updated_at
    BEFORE UPDATE ON curfew_configs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- RLS POLICIES
-- =============================================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE curfew_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE xp_transactions ENABLE ROW LEVEL SECURITY;

-- Organizations: owners can CRUD their own
DROP POLICY IF EXISTS organizations_owner_all ON organizations;
CREATE POLICY organizations_owner_all ON organizations
    FOR ALL
    USING (owner_user_id = current_setting('app.user_id', TRUE)::UUID)
    WITH CHECK (owner_user_id = current_setting('app.user_id', TRUE)::UUID);

-- Curfew configs: users can CRUD their own
DROP POLICY IF EXISTS curfew_configs_owner_all ON curfew_configs;
CREATE POLICY curfew_configs_owner_all ON curfew_configs
    FOR ALL
    USING (user_id = current_setting('app.user_id', TRUE)::UUID)
    WITH CHECK (user_id = current_setting('app.user_id', TRUE)::UUID);

-- XP transactions: read-only for own data
DROP POLICY IF EXISTS xp_transactions_select_own ON xp_transactions;
CREATE POLICY xp_transactions_select_own ON xp_transactions
    FOR SELECT
    USING (user_id = current_setting('app.user_id', TRUE)::UUID);
