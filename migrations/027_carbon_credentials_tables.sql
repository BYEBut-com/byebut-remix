-- Migration: Carbon Credentials and Transactions Tables
-- Description: Tables for ESG compliance and carbon tracking
-- Version: 027

-- Carbon Credentials Table
CREATE TABLE IF NOT EXISTS carbon_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    total_credits INTEGER NOT NULL DEFAULT 0,
    available_credits INTEGER NOT NULL DEFAULT 0,
    verified_credits INTEGER NOT NULL DEFAULT 0,
    co2_avoided_kg DECIMAL(12, 2) NOT NULL DEFAULT 0,
    certification_level VARCHAR(20) NOT NULL DEFAULT 'bronze' CHECK (certification_level IN ('bronze', 'silver', 'gold', 'platinum')),
    last_verified_at TIMESTAMP WITH TIME ZONE,
    verification_data JSONB,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organization_id)
);

-- Carbon Transactions Table
CREATE TABLE IF NOT EXISTS carbon_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('earned', 'redeemed', 'transferred', 'retired')),
    amount INTEGER NOT NULL,
    co2_avoided_kg DECIMAL(12, 2),
    source VARCHAR(100),
    verification_data JSONB,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
    transaction_hash VARCHAR(255),
    reference_id VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ESG Compliance Metrics Table
CREATE TABLE IF NOT EXISTS esg_compliance_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    reporting_period_start DATE NOT NULL,
    reporting_period_end DATE NOT NULL,
    environmental_score DECIMAL(5, 2) NOT NULL DEFAULT 0,
    social_score DECIMAL(5, 2) NOT NULL DEFAULT 0,
    governance_score DECIMAL(5, 2) NOT NULL DEFAULT 0,
    overall_esg_score DECIMAL(5, 2) NOT NULL DEFAULT 0,
    carbon_footprint_reduction_tn DECIMAL(12, 2) NOT NULL DEFAULT 0,
    energy_efficiency_improvement DECIMAL(5, 2) NOT NULL DEFAULT 0,
    employee_wellbeing_index DECIMAL(5, 2) NOT NULL DEFAULT 0,
    digital_detox_hours DECIMAL(12, 2) NOT NULL DEFAULT 0,
    compliance_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (compliance_status IN ('pending', 'compliant', 'non_compliant', 'review')),
    certification_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    report_data JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organization_id, reporting_period_start, reporting_period_end)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_carbon_credentials_org ON carbon_credentials(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_org ON carbon_transactions(organization_id);
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_type ON carbon_transactions(type);
CREATE INDEX IF NOT EXISTS idx_carbon_transactions_created ON carbon_transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_esg_metrics_org ON esg_compliance_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_metrics_period ON esg_compliance_metrics(reporting_period_start, reporting_period_end);

-- RLS Policies
ALTER TABLE carbon_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE carbon_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE esg_compliance_metrics ENABLE ROW LEVEL SECURITY;

-- Carbon Credentials RLS
CREATE POLICY "Users can view own org carbon credentials"
    ON carbon_credentials FOR SELECT
    USING (
        organization_id IN (
            SELECT id FROM organizations WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage carbon credentials"
    ON carbon_credentials FOR ALL
    USING (auth.role() = 'service_role');

-- Carbon Transactions RLS
CREATE POLICY "Users can view own org carbon transactions"
    ON carbon_transactions FOR SELECT
    USING (
        organization_id IN (
            SELECT id FROM organizations WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage carbon transactions"
    ON carbon_transactions FOR ALL
    USING (auth.role() = 'service_role');

-- ESG Metrics RLS
CREATE POLICY "Users can view own org esg metrics"
    ON esg_compliance_metrics FOR SELECT
    USING (
        organization_id IN (
            SELECT id FROM organizations WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Service role can manage esg metrics"
    ON esg_compliance_metrics FOR ALL
    USING (auth.role() = 'service_role');

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_carbon_credentials_updated_at
    BEFORE UPDATE ON carbon_credentials
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_carbon_transactions_updated_at
    BEFORE UPDATE ON carbon_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_esg_metrics_updated_at
    BEFORE UPDATE ON esg_compliance_metrics
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
