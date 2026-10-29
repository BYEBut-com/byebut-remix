-- Carbon Engine Tables for Go Backend
-- Migration: 20260821000002_carbon_engine_tables.sql
-- Description: Creates tables for Carbon Engine, ESG Scoring, and Carbon Credits

-- ==========================================
-- CARBON METRICS
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_metrics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    device_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    organization_id TEXT NOT NULL,
    
    -- Energy savings metrics
    screen_time_reduction_kwh DECIMAL(10, 4) DEFAULT 0,
    battery_optimization_kwh DECIMAL(10, 4) DEFAULT 0,
    network_efficiency_kwh DECIMAL(10, 4) DEFAULT 0,
    total_energy_saved_kwh DECIMAL(10, 4) DEFAULT 0,
    
    -- CO2 metrics
    co2_saved_grams DECIMAL(10, 2) DEFAULT 0,
    co2_equivalent_tonnes DECIMAL(10, 6) DEFAULT 0,
    
    -- Environmental impact
    device_lifetime_extended_days INTEGER DEFAULT 0,
    e_waste_reduced_kg DECIMAL(10, 4) DEFAULT 0,
    
    -- Productivity metrics
    productivity_hours_saved DECIMAL(10, 2) DEFAULT 0,
    productivity_value_usd DECIMAL(10, 2) DEFAULT 0,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT fk_carbon_metrics_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_carbon_metrics_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Indexes for carbon_metrics
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_device_id ON carbon_metrics(device_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_user_id ON carbon_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_id ON carbon_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_timestamp ON carbon_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_carbon_metrics_org_timestamp ON carbon_metrics(organization_id, timestamp DESC);

-- ==========================================
-- CARBON CREDITS
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_credits (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    credit_id TEXT UNIQUE NOT NULL,
    organization_id TEXT NOT NULL,
    
    -- Carbon amount
    co2_grams DECIMAL(10, 2) NOT NULL,
    co2_tonnes DECIMAL(10, 6) NOT NULL,
    energy_saved_kwh DECIMAL(10, 4) NOT NULL,
    
    -- Status tracking
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired', 'revoked')),
    issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    
    -- Certification
    certification_id TEXT,
    certification_level TEXT DEFAULT 'bronze' CHECK (certification_level IN ('bronze', 'silver', 'gold', 'platinum')),
    verification_data JSONB DEFAULT '{}',
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT fk_carbon_credits_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Indexes for carbon_credits
CREATE INDEX IF NOT EXISTS idx_carbon_credits_credit_id ON carbon_credits(credit_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_org_id ON carbon_credits(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_status ON carbon_credits(status);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_expires_at ON carbon_credits(expires_at);
CREATE INDEX IF NOT EXISTS idx_carbon_credits_certification ON carbon_credits(certification_id);

-- ==========================================
-- CARBON CREDIT TRANSACTIONS
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_credit_transactions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    transaction_id TEXT UNIQUE NOT NULL,
    from_credit_id TEXT,
    to_credit_id TEXT,
    from_organization_id TEXT,
    to_organization_id TEXT,
    
    -- Transaction details
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('issued', 'transferred', 'used', 'expired', 'revoked')),
    co2_tonnes DECIMAL(10, 6) NOT NULL,
    price_usd DECIMAL(10, 2),
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled')),
    
    -- Marketplace
    marketplace_id TEXT,
    listing_price_usd DECIMAL(10, 2),
    sold_price_usd DECIMAL(10, 2),
    
    -- Metadata
    transaction_metadata JSONB DEFAULT '{}',
    initiated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Constraints
    CONSTRAINT fk_carbon_tx_from_org FOREIGN KEY (from_organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
    CONSTRAINT fk_carbon_tx_to_org FOREIGN KEY (to_organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);

-- Indexes for carbon_credit_transactions
CREATE INDEX IF NOT EXISTS idx_carbon_tx_transaction_id ON carbon_credit_transactions(transaction_id);
CREATE INDEX IF NOT EXISTS idx_carbon_tx_from_org ON carbon_credit_transactions(from_organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_tx_to_org ON carbon_credit_transactions(to_organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_tx_type ON carbon_credit_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_carbon_tx_status ON carbon_credit_transactions(status);
CREATE INDEX IF NOT EXISTS idx_carbon_tx_initiated_at ON carbon_credit_transactions(initiated_at DESC);

-- ==========================================
-- CARBON AGGREGATED METRICS
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_aggregated_metrics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id TEXT NOT NULL,
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
    
    -- Aggregated energy metrics
    total_energy_saved_kwh DECIMAL(10, 4) DEFAULT 0,
    total_co2_saved_tonnes DECIMAL(10, 6) DEFAULT 0,
    total_co2_saved_grams DECIMAL(10, 2) DEFAULT 0,
    
    -- Counts
    device_count INTEGER DEFAULT 0,
    employee_count INTEGER DEFAULT 0,
    
    -- Value metrics
    monetary_value_usd DECIMAL(10, 2) DEFAULT 0,
    productivity_value_usd DECIMAL(10, 2) DEFAULT 0,
    total_value_usd DECIMAL(10, 2) DEFAULT 0,
    carbon_credit_market_value DECIMAL(10, 2) DEFAULT 0,
    
    -- Scores
    carbon_intensity_avg DECIMAL(10, 4) DEFAULT 0,
    energy_efficiency_score DECIMAL(10, 2) DEFAULT 0,
    wellness_score DECIMAL(10, 2) DEFAULT 0,
    
    -- Credit counts
    total_credits_issued INTEGER DEFAULT 0,
    active_credits INTEGER DEFAULT 0,
    used_credits INTEGER DEFAULT 0,
    expired_credits INTEGER DEFAULT 0,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT fk_carbon_agg_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
    CONSTRAINT uq_carbon_agg_period UNIQUE (organization_id, period_start, period_end, period_type)
);

-- Indexes for carbon_aggregated_metrics
CREATE INDEX IF NOT EXISTS idx_carbon_agg_org_id ON carbon_aggregated_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_agg_period_type ON carbon_aggregated_metrics(period_type);
CREATE INDEX IF NOT EXISTS idx_carbon_agg_period_end ON carbon_aggregated_metrics(period_end DESC);

-- ==========================================
-- CARBON CERTIFICATIONS
-- ==========================================
CREATE TABLE IF NOT EXISTS carbon_certifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    certification_id TEXT UNIQUE NOT NULL,
    organization_id TEXT NOT NULL,
    
    -- Certification details
    certification_level TEXT NOT NULL CHECK (certification_level IN ('bronze', 'silver', 'gold', 'platinum')),
    certification_type TEXT NOT NULL,
    
    -- ESG Scores
    esg_score DECIMAL(10, 2),
    environmental_score DECIMAL(10, 2),
    social_score DECIMAL(10, 2),
    governance_score DECIMAL(10, 2),
    
    -- Validity
    issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    valid_from TIMESTAMP WITH TIME ZONE NOT NULL,
    valid_until TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE,
    revocation_reason TEXT,
    
    -- Verification
    verification_method TEXT,
    verification_status TEXT DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    verified_by TEXT,
    verified_at TIMESTAMP WITH TIME ZONE,
    
    -- Documents
    certificate_url TEXT,
    report_url TEXT,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT fk_carbon_cert_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Indexes for carbon_certifications
CREATE INDEX IF NOT EXISTS idx_carbon_cert_certification_id ON carbon_certifications(certification_id);
CREATE INDEX IF NOT EXISTS idx_carbon_cert_org_id ON carbon_certifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_cert_level ON carbon_certifications(certification_level);
CREATE INDEX IF NOT EXISTS idx_carbon_cert_valid_until ON carbon_certifications(valid_until);
CREATE INDEX IF NOT EXISTS idx_carbon_cert_verification_status ON carbon_certifications(verification_status);

-- ==========================================
-- ESG SCORES
-- ==========================================
CREATE TABLE IF NOT EXISTS esg_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id TEXT UNIQUE NOT NULL,
    
    -- Overall score
    score DECIMAL(10, 2) NOT NULL,
    
    -- Component scores
    environmental DECIMAL(10, 2) NOT NULL,
    social DECIMAL(10, 2) NOT NULL,
    governance DECIMAL(10, 2) NOT NULL,
    
    -- Detailed metrics
    carbon_intensity DECIMAL(10, 4),
    energy_efficiency DECIMAL(10, 2),
    waste_reduction DECIMAL(10, 2),
    wellness_score DECIMAL(10, 2),
    
    -- Compliance
    esg_compliance TEXT,
    certification_level TEXT,
    
    -- Calculation metadata
    calculation_metadata JSONB DEFAULT '{}',
    calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT fk_esg_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Indexes for esg_scores
CREATE INDEX IF NOT EXISTS idx_esg_org_id ON esg_scores(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_score ON esg_scores(score DESC);
CREATE INDEX IF NOT EXISTS idx_esg_calculated_at ON esg_scores(calculated_at DESC);

-- ==========================================
-- COMPLIANCE LEVELS
-- ==========================================
CREATE TABLE IF NOT EXISTS compliance_levels (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    level TEXT UNIQUE NOT NULL CHECK (level IN ('basic', 'gdpr', 'lgpd', 'ccpa', 'hipaa', 'soc2', 'iso27001', 'custom')),
    description TEXT NOT NULL,
    config JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for compliance_levels
CREATE INDEX IF NOT EXISTS idx_compliance_level ON compliance_levels(level);

-- ==========================================
-- ENCRYPTION KEYS
-- ==========================================
CREATE TABLE IF NOT EXISTS encryption_keys (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id TEXT NOT NULL,
    key_material TEXT NOT NULL,
    algorithm TEXT DEFAULT 'AES-256-GCM',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    rotated_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    key_version INTEGER DEFAULT 1,
    
    -- Constraints
    CONSTRAINT fk_encryption_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Indexes for encryption_keys
CREATE INDEX IF NOT EXISTS idx_encryption_org_id ON encryption_keys(organization_id);
CREATE INDEX IF NOT EXISTS idx_encryption_is_active ON encryption_keys(is_active);
CREATE INDEX IF NOT EXISTS idx_encryption_key_version ON encryption_keys(key_version DESC);

-- ==========================================
-- AUDIT LOGS
-- ==========================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id TEXT NOT NULL,
    user_id TEXT,
    
    -- Action details
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    
    -- Request context
    ip_address TEXT,
    user_agent TEXT,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    status TEXT DEFAULT 'success' CHECK (status IN ('success', 'failed', 'denied')),
    failure_reason TEXT,
    data_sensitivity TEXT DEFAULT 'internal' CHECK (data_sensitivity IN ('public', 'internal', 'confidential', 'restricted')),
    
    -- Encryption
    encrypted_content TEXT NOT NULL,
    encryption_iv TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    
    -- Constraints
    CONSTRAINT fk_audit_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);

-- Indexes for audit_logs
CREATE INDEX IF NOT EXISTS idx_audit_org_id ON audit_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_resource ON audit_logs(resource_type, resource_id);

-- ==========================================
-- RLS POLICIES
-- ==========================================

-- Enable RLS on all tables
ALTER TABLE carbon_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_aggregated_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE esg_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE encryption_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Carbon Metrics RLS
CREATE POLICY "Users can view own carbon metrics" ON carbon_metrics
    FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Service role can manage all carbon metrics" ON carbon_metrics
    FOR ALL USING (auth.role() = 'service_role');

-- Carbon Credits RLS
CREATE POLICY "Organizations can view own carbon credits" ON carbon_credits
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage all carbon credits" ON carbon_credits
    FOR ALL USING (auth.role() = 'service_role');

-- Carbon Credit Transactions RLS
CREATE POLICY "Organizations can view own transactions" ON carbon_credit_transactions
    FOR SELECT USING (
        from_organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        ) OR
        to_organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage all transactions" ON carbon_credit_transactions
    FOR ALL USING (auth.role() = 'service_role');

-- Carbon Aggregated Metrics RLS
CREATE POLICY "Organizations can view own aggregated metrics" ON carbon_aggregated_metrics
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage all aggregated metrics" ON carbon_aggregated_metrics
    FOR ALL USING (auth.role() = 'service_role');

-- Carbon Certifications RLS
CREATE POLICY "Organizations can view own certifications" ON carbon_certifications
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage all certifications" ON carbon_certifications
    FOR ALL USING (auth.role() = 'service_role');

-- ESG Scores RLS
CREATE POLICY "Organizations can view own ESG scores" ON esg_scores
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage all ESG scores" ON esg_scores
    FOR ALL USING (auth.role() = 'service_role');

-- Encryption Keys RLS
CREATE POLICY "Organizations can view own encryption keys" ON encryption_keys
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage all encryption keys" ON encryption_keys
    FOR ALL USING (auth.role() = 'service_role');

-- Audit Logs RLS
CREATE POLICY "Organizations can view own audit logs" ON audit_logs
    FOR SELECT USING (
        organization_id IN (
            SELECT id FROM organizations 
            WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can insert audit logs" ON audit_logs
    FOR INSERT WITH CHECK (auth.role() = 'service_role');

CREATE POLICY "Service role can manage all audit logs" ON audit_logs
    FOR ALL USING (auth.role() = 'service_role');

-- ==========================================
-- TRIGGERS
-- ==========================================

-- Update timestamp trigger for carbon_credits
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_carbon_credits_updated_at
    BEFORE UPDATE ON carbon_credits
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_aggregated_metrics_updated_at
    BEFORE UPDATE ON carbon_aggregated_metrics
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_certifications_updated_at
    BEFORE UPDATE ON carbon_certifications
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_esg_scores_updated_at
    BEFORE UPDATE ON esg_scores
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_compliance_levels_updated_at
    BEFORE UPDATE ON compliance_levels
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ==========================================
-- FUNCTIONS
-- ==========================================

-- Function to expire carbon credits
CREATE OR REPLACE FUNCTION expire_carbon_credits()
RETURNS INTEGER AS $$
DECLARE
    expired_count INTEGER;
BEGIN
    UPDATE carbon_credits
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'active' AND expires_at < NOW();
    
    GET DIAGNOSTICS expired_count = ROW_COUNT;
    RETURN expired_count;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate ESG score from carbon metrics
CREATE OR REPLACE FUNCTION calculate_esg_score(org_id TEXT)
RETURNS DECIMAL AS $$
DECLARE
    total_energy DECIMAL;
    total_co2 DECIMAL;
    device_count INTEGER;
    esg_score DECIMAL;
BEGIN
    SELECT 
        COALESCE(SUM(total_energy_saved_kwh), 0),
        COALESCE(SUM(co2_saved_grams), 0),
        COUNT(DISTINCT device_id)
    INTO total_energy, total_co2, device_count
    FROM carbon_metrics
    WHERE organization_id = org_id
    AND timestamp > NOW() - INTERVAL '30 days';
    
    IF device_count = 0 THEN
        RETURN 0;
    END IF;
    
    -- Simple ESG calculation (can be enhanced)
    esg_score = (total_energy * 0.4) + (total_co2 / 1000.0 * 0.3) + (device_count * 0.3);
    
    -- Normalize to 0-100 scale
    esg_score = LEAST(esg_score, 100);
    
    RETURN esg_score;
END;
$$ LANGUAGE plpgsql;
