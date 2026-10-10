-- Performance-Based Contracts Table
-- Supports pay-per-kWh/ton CO2 billing models for Casino, Government, Retail segments
-- Migration: 20261009_performance_based_contracts.sql

CREATE TABLE IF NOT EXISTS performance_based_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  segment TEXT NOT NULL CHECK (segment IN ('casino', 'government', 'retail')),
  setup_fee_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  monthly_base_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  per_unit_usd NUMERIC(10,4) NOT NULL DEFAULT 0, -- Price per kWh or ton CO2
  unit_type TEXT NOT NULL CHECK (unit_type IN ('kwh', 'ton_co2')),
  baseline_value NUMERIC(15,2), -- Initial consumption/emissions value
  current_value NUMERIC(15,2), -- Current consumption/emissions value
  minimum_savings_pct NUMERIC(5,2) DEFAULT 0, -- Minimum savings guarantee percentage
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'completed', 'cancelled')),
  contract_start TIMESTAMP WITH TIME ZONE NOT NULL,
  contract_end TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_performance_contracts_customer ON performance_based_contracts(customer_id);
CREATE INDEX IF NOT EXISTS idx_performance_contracts_segment ON performance_based_contracts(segment);
CREATE INDEX IF NOT EXISTS idx_performance_contracts_status ON performance_based_contracts(status);
CREATE INDEX IF NOT EXISTS idx_performance_contracts_dates ON performance_based_contracts(contract_start, contract_end);

-- Row Level Security
ALTER TABLE performance_based_contracts ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON performance_based_contracts
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read their own contracts
CREATE POLICY "users_read_own" ON performance_based_contracts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = customer_id);

-- Admins can read all
CREATE POLICY "admins_read_all" ON performance_based_contracts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE performance_based_contracts IS 'Contracts for performance-based billing (pay-per-kWh/ton CO2)';
COMMENT ON COLUMN performance_based_contracts.setup_fee_usd IS 'One-time setup fee in USD';
COMMENT ON COLUMN performance_based_contracts.per_unit_usd IS 'Price per unit saved (kWh or ton CO2)';
COMMENT ON COLUMN performance_based_contracts.baseline_value IS 'Initial consumption/emissions baseline';
COMMENT ON COLUMN performance_based_contracts.minimum_savings_pct IS 'Minimum savings guarantee percentage (e.g., 30 for 30%)';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_performance_contracts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS performance_contracts_updated_at_trigger ON performance_based_contracts;
CREATE TRIGGER performance_contracts_updated_at_trigger
  BEFORE UPDATE ON performance_based_contracts
  FOR EACH ROW
  EXECUTE FUNCTION update_performance_contracts_updated_at();
