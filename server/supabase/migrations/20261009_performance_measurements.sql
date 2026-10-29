-- Performance Measurements Table
-- Tracks daily/weekly measurements for performance-based contracts
-- Migration: 20261009_performance_measurements.sql

CREATE TABLE IF NOT EXISTS performance_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES performance_based_contracts(id) ON DELETE CASCADE,
  measurement_date DATE NOT NULL,
  measurement_value NUMERIC(15,2) NOT NULL, -- Current consumption/emissions
  baseline_value NUMERIC(15,2) NOT NULL, -- Baseline for comparison
  savings_value NUMERIC(15,2) GENERATED ALWAYS AS (baseline_value - measurement_value) STORED,
  calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance queries
CREATE INDEX IF NOT EXISTS idx_performance_measurements_contract ON performance_measurements(contract_id);
CREATE INDEX IF NOT EXISTS idx_performance_measurements_date ON performance_measurements(measurement_date);
CREATE INDEX IF NOT EXISTS idx_performance_measurements_contract_date ON performance_measurements(contract_id, measurement_date);

-- Unique constraint to prevent duplicate measurements per contract per day
CREATE UNIQUE INDEX IF NOT EXISTS idx_performance_measurements_unique_contract_date
  ON performance_measurements(contract_id, measurement_date);

-- Row Level Security
ALTER TABLE performance_measurements ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "service_role_all" ON performance_measurements
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can read measurements for their contracts
CREATE POLICY "users_read_own" ON performance_measurements
  FOR SELECT
  TO authenticated
  USING (
    contract_id IN (
      SELECT id FROM performance_based_contracts WHERE customer_id = auth.uid()
    )
  );

-- Admins can read all
CREATE POLICY "admins_read_all" ON performance_measurements
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Comments
COMMENT ON TABLE performance_measurements IS 'Daily/weekly measurements for performance-based contracts';
COMMENT ON COLUMN performance_measurements.savings_value IS 'Calculated as baseline_value - measurement_value';
COMMENT ON COLUMN performance_measurements.notes IS 'Optional notes about measurement (e.g., sensor issues, anomalies)';
