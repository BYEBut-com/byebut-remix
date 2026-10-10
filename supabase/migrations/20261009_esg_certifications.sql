-- ESG Certifications Table
-- Supports revenue share model for ESG certifications
-- Migration: 20261009_esg_certifications.sql

CREATE TABLE IF NOT EXISTS esg_certifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  certification_type TEXT NOT NULL CHECK (certification_type IN ('basic', 'premium', 'enterprise')),
  certification_fee_usd NUMERIC(10,2) NOT NULL,
  annual_savings_usd NUMERIC(15,2) NOT NULL, -- Total energy/carbon savings for the year
  revenue_share_pct NUMERIC(5,4) NOT NULL DEFAULT 0.25, -- Percentage of savings (e.g., 0.25 for 25%)
  revenue_share_usd NUMERIC(15,2) GENERATED ALWAYS AS (annual_savings_usd * revenue_share_pct) STORED,
  issue_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'expired', 'revoked')),
  certificate_url TEXT,
  audit_report_url TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_esg_certifications_customer ON esg_certifications(customer_id);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_org ON esg_certifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_type ON esg_certifications(certification_type);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_status ON esg_certifications(status);
CREATE INDEX IF NOT EXISTS idx_esg_certifications_dates ON esg_certifications(issue_date, expiry_date);

-- Row Level Security
ALTER TABLE esg_certifications ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON esg_certifications
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own certifications
CREATE POLICY "users_read_own" ON esg_certifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON esg_certifications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE esg_certifications IS 'ESG certifications with revenue share model';
COMMENT ON COLUMN esg_certifications.revenue_share_pct IS 'Percentage of annual savings (e.g., 0.25 for 25%)';
COMMENT ON COLUMN esg_certifications.revenue_share_usd IS 'Calculated as annual_savings_usd * revenue_share_pct';
COMMENT ON COLUMN esg_certifications.certificate_url IS 'URL to the downloadable certificate PDF';
COMMENT ON COLUMN esg_certifications.audit_report_url IS 'URL to the audit report (for premium/enterprise)';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_esg_certifications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS esg_certifications_updated_at_trigger ON esg_certifications;
CREATE TRIGGER esg_certifications_updated_at_trigger
  BEFORE UPDATE ON esg_certifications
  FOR EACH ROW
  EXECUTE FUNCTION update_esg_certifications_updated_at();
