-- Data Analytics Subscriptions Table
-- Supports DaaS (Data as a Service) monetization
-- Migration: 20261009_data_analytics_subscriptions.sql

CREATE TABLE IF NOT EXISTS data_analytics_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('analytics', 'benchmarking', 'insights', 'api')),
  monthly_fee_usd NUMERIC(10,2) NOT NULL,
  api_calls_included INTEGER DEFAULT 0,
  api_calls_used INTEGER DEFAULT 0,
  overage_per_call_usd NUMERIC(10,4) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'suspended', 'cancelled')),
  subscription_start TIMESTAMP WITH TIME ZONE NOT NULL,
  subscription_end TIMESTAMP WITH TIME ZONE,
  auto_renew BOOLEAN DEFAULT true,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_data_analytics_customer ON data_analytics_subscriptions(customer_id);
CREATE INDEX IF NOT EXISTS idx_data_analytics_org ON data_analytics_subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_data_analytics_type ON data_analytics_subscriptions(service_type);
CREATE INDEX IF NOT EXISTS idx_data_analytics_status ON data_analytics_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_data_analytics_dates ON data_analytics_subscriptions(subscription_start, subscription_end);

-- Row Level Security
ALTER TABLE data_analytics_subscriptions ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON data_analytics_subscriptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own subscriptions
CREATE POLICY "users_read_own" ON data_analytics_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON data_analytics_subscriptions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE data_analytics_subscriptions IS 'Data analytics subscriptions (DaaS) - Analytics, Benchmarking, Insights, API';
COMMENT ON COLUMN data_analytics_subscriptions.api_calls_included IS 'Number of API calls included in monthly fee';
COMMENT ON COLUMN data_analytics_subscriptions.api_calls_used IS 'Number of API calls used in current billing period';
COMMENT ON COLUMN data_analytics_subscriptions.overage_per_call_usd IS 'Price per API call over included limit';
COMMENT ON COLUMN data_analytics_subscriptions.auto_renew IS 'Whether subscription auto-renews at end of period';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_data_analytics_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS data_analytics_updated_at_trigger ON data_analytics_subscriptions;
CREATE TRIGGER data_analytics_updated_at_trigger
  BEFORE UPDATE ON data_analytics_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_data_analytics_updated_at();
