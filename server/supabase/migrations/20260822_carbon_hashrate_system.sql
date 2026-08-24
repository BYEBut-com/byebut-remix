-- =====================================================
-- CARBON HASHRATE SYSTEM MIGRATION
-- =====================================================
-- Description: Complete database schema for Carbon Mining, ESG Scoring, and Sponsored Challenges
-- Date: 2026-08-22
-- Author: ByeBut Team
-- =====================================================

BEGIN;

-- =====================================================
-- 1. CARBON TRANSACTIONS TABLE
-- =====================================================
-- Stores all carbon credit transactions (earned, spent, transferred)
CREATE TABLE IF NOT EXISTS carbon_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('earned', 'spent', 'transferred', 'expired')),
    amount INTEGER NOT NULL, -- Carbon credits in grams of CO2
    co2_avoided_kg DECIMAL(10, 3), -- Actual CO2 avoided in kg
    source TEXT NOT NULL, -- 'mobile_telemetry_simulation', 'carbon_miner', 'sponsored_challenge', etc.
    verification_data JSONB, -- Additional verification metadata
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_org ON carbon_transactions(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_type ON carbon_transactions(type);
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_source ON carbon_transactions(source);
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_created ON carbon_transactions(created_at DESC);

-- =====================================================
-- 2. CARBON CREDENTIALS TABLE
-- =====================================================
-- Aggregated carbon credit balance and certification for organizations
CREATE TABLE IF NOT EXISTS carbon_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
    total_credits INTEGER NOT NULL DEFAULT 0, -- Total credits earned (lifetime)
    available_credits INTEGER NOT NULL DEFAULT 0, -- Current available credits
    verified_credits INTEGER NOT NULL DEFAULT 0, -- Credits verified by third party
    co2_avoided_kg DECIMAL(10, 3) NOT NULL DEFAULT 0, -- Total CO2 avoided in kg
    certification_level TEXT DEFAULT 'basic' CHECK (certification_level IN ('basic', 'silver', 'gold', 'platinum')),
    last_certification_date TIMESTAMPTZ,
    metadata JSONB, -- Additional data (active_miners, etc.)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index
CREATE INDEX IF NOT EXISTS idx_carbon_credentials_org ON carbon_credentials(organization_id);

-- =====================================================
-- 3. CARBON CREDITS TABLE
-- =====================================================
-- Individual carbon credit tokens (for trading/marketplace)
CREATE TABLE IF NOT EXISTS carbon_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    credit_id TEXT NOT NULL UNIQUE, -- Public credit ID (e.g., "CARBON-ABC123")
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    co2_grams DECIMAL(10, 3) NOT NULL, -- CO2 in grams
    co2_tonnes DECIMAL(10, 6) NOT NULL, -- CO2 in tonnes
    energy_saved_kwh DECIMAL(10, 3), -- Energy saved in kWh
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired', 'transferred')),
    certification_id TEXT, -- External certification ID
    certification_level TEXT,
    verification_data JSONB,
    metadata JSONB,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_carbon_credits_org ON carbon_credits(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_status ON carbon_credits(status);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_credit_id ON carbon_credits(credit_id);

-- =====================================================
-- 4. CARBON CREDIT TRANSACTIONS (MARKETPLACE)
-- =====================================================
-- Marketplace transactions for buying/selling carbon credits
CREATE TABLE IF NOT EXISTS carbon_credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id TEXT NOT NULL UNIQUE,
    from_credit_id TEXT REFERENCES carbon_credits(credit_id) ON DELETE SET NULL,
    from_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    to_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('issued', 'transferred', 'sold', 'purchased', 'retired')),
    co2_tonnes DECIMAL(10, 6) NOT NULL,
    price_usd DECIMAL(10, 2),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled')),
    marketplace_id TEXT,
    listing_price_usd DECIMAL(10, 2),
    sold_price_usd DECIMAL(10, 2),
    initiated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_carbon_credit_txn_from_org ON carbon_credit_transactions(from_organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credit_txn_to_org ON carbon_credit_transactions(to_organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credit_txn_status ON carbon_credit_transactions(status);

-- =====================================================
-- 5. ESG SCORES TABLE
-- =====================================================
-- Environmental, Social, Governance scores for organizations
CREATE TABLE IF NOT EXISTS esg_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    score DECIMAL(5, 2) NOT NULL CHECK (score >= 0 AND score <= 100), -- Overall ESG score (0-100)
    environmental DECIMAL(5, 2) NOT NULL CHECK (environmental >= 0 AND environmental <= 100),
    social DECIMAL(5, 2) NOT NULL CHECK (social >= 0 AND social <= 100),
    governance DECIMAL(5, 2) NOT NULL CHECK (governance >= 0 AND governance <= 100),
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Detailed metrics
    carbon_intensity DECIMAL(10, 3), -- gCO2 per employee
    energy_efficiency DECIMAL(10, 3), -- kWh per employee
    waste_reduction DECIMAL(10, 3), -- kg e-waste reduced
    wellness_score DECIMAL(5, 2), -- employee wellness (0-100)
    
    -- Compliance
    esg_compliance BOOLEAN NOT NULL DEFAULT FALSE,
    certification_level TEXT CHECK (certification_level IN ('developing', 'basic', 'silver', 'gold', 'platinum')),
    calculation_metadata JSONB,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_esg_scores_org ON esg_scores(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_scores_calculated ON esg_scores(calculated_at DESC);
CREATE INDEX IF NOT EXISTS idx_esg_scores_score ON esg_scores(score DESC);

-- =====================================================
-- 6. CARBON CERTIFICATIONS TABLE
-- =====================================================
-- Official carbon/ESG certifications issued to organizations
CREATE TABLE IF NOT EXISTS carbon_certifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    certification_id TEXT NOT NULL UNIQUE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    certification_level TEXT NOT NULL CHECK (certification_level IN ('basic', 'silver', 'gold', 'platinum')),
    certification_type TEXT NOT NULL CHECK (certification_type IN ('carbon-positive', 'esg-compliant', 'sustainability-leader')),
    
    -- Scores at time of certification
    esg_score DECIMAL(5, 2) NOT NULL,
    environmental_score DECIMAL(5, 2) NOT NULL,
    social_score DECIMAL(5, 2) NOT NULL,
    governance_score DECIMAL(5, 2) NOT NULL,
    
    -- Validity
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_from TIMESTAMPTZ NOT NULL,
    valid_until TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    revocation_reason TEXT,
    
    -- Verification
    verification_method TEXT NOT NULL CHECK (verification_method IN ('automatic', 'manual', 'third-party')),
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    verified_by TEXT,
    verified_at TIMESTAMPTZ,
    
    -- Documents
    certificate_url TEXT,
    report_url TEXT,
    
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_carbon_cert_org ON carbon_certifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_cert_status ON carbon_certifications(verification_status);
CREATE INDEX IF NOT EXISTS idx_carbon_cert_valid ON carbon_certifications(valid_until);

-- =====================================================
-- 7. CARBON METRICS (RAW DATA)
-- =====================================================
-- Raw carbon footprint metrics from devices
CREATE TABLE IF NOT EXISTS carbon_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Energy savings (kWh)
    screen_time_reduction_kwh DECIMAL(10, 6),
    battery_optimization_kwh DECIMAL(10, 6),
    network_efficiency_kwh DECIMAL(10, 6),
    total_energy_saved_kwh DECIMAL(10, 6) NOT NULL,
    
    -- Carbon footprint (grams CO2)
    co2_saved_grams DECIMAL(10, 3) NOT NULL,
    co2_equivalent_tonnes DECIMAL(10, 6),
    
    -- Device longevity impact
    device_lifetime_extended_days INTEGER DEFAULT 0,
    e_waste_reduced_kg DECIMAL(10, 3) DEFAULT 0,
    
    -- Productivity impact
    productivity_hours_saved DECIMAL(10, 2) DEFAULT 0,
    productivity_value_usd DECIMAL(10, 2) DEFAULT 0,
    
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org ON carbon_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_user ON carbon_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_timestamp ON carbon_metrics(timestamp DESC);

-- =====================================================
-- 8. AGGREGATED CARBON METRICS
-- =====================================================
-- Pre-aggregated metrics for faster reporting
CREATE TABLE IF NOT EXISTS carbon_metrics_aggregated (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    
    -- Aggregated values
    total_energy_saved_kwh DECIMAL(12, 6) NOT NULL,
    total_co2_saved_kg DECIMAL(12, 3) NOT NULL,
    total_device_lifetime_days INTEGER NOT NULL,
    total_e_waste_reduced_kg DECIMAL(12, 3) NOT NULL,
    total_productivity_hours DECIMAL(12, 2) NOT NULL,
    total_productivity_value_usd DECIMAL(12, 2) NOT NULL,
    
    -- Counts
    device_count INTEGER NOT NULL,
    user_count INTEGER NOT NULL,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    UNIQUE(organization_id, period_type, period_start)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_agg_org ON carbon_metrics_aggregated(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_agg_period ON carbon_metrics_aggregated(period_type, period_start DESC);

-- =====================================================
-- 9. UPDATE EXISTING TABLES (ADD METADATA IF NOT EXISTS)
-- =====================================================

-- Add metadata to organizations if not exists (for active_miners, enrolled_challenges, etc.)
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'metadata'
    ) THEN
        ALTER TABLE organizations ADD COLUMN metadata JSONB DEFAULT '{}'::jsonb;
    END IF;
END $$;

-- =====================================================
-- 10. ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS
ALTER TABLE carbon_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE esg_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_metrics_aggregated ENABLE ROW LEVEL SECURITY;

-- Policies: Users can only access their own organization's data
-- Uses organization_members table to check membership
CREATE POLICY carbon_transactions_policy ON carbon_transactions
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY carbon_credentials_policy ON carbon_credentials
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY carbon_credits_policy ON carbon_credits
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY carbon_credit_transactions_policy ON carbon_credit_transactions
    FOR ALL USING (
        from_organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        ) OR to_organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY esg_scores_policy ON esg_scores
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY carbon_certifications_policy ON carbon_certifications
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY carbon_metrics_policy ON carbon_metrics
    FOR ALL USING (
        user_id = auth.uid() OR organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

CREATE POLICY carbon_metrics_aggregated_policy ON carbon_metrics_aggregated
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
        )
    );

-- =====================================================
-- 11. TRIGGERS FOR UPDATED_AT
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_carbon_transactions_updated_at BEFORE UPDATE ON carbon_transactions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_credentials_updated_at BEFORE UPDATE ON carbon_credentials
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_credits_updated_at BEFORE UPDATE ON carbon_credits
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_credit_transactions_updated_at BEFORE UPDATE ON carbon_credit_transactions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_esg_scores_updated_at BEFORE UPDATE ON esg_scores
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_certifications_updated_at BEFORE UPDATE ON carbon_certifications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_metrics_aggregated_updated_at BEFORE UPDATE ON carbon_metrics_aggregated
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMIT;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- Summary:
-- - 8 new tables created for Carbon Hashrate system
-- - RLS policies applied for security
-- - Indexes created for performance
-- - Triggers for automatic timestamp updates
-- =====================================================
