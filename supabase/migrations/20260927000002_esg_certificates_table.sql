/**
 * ESG Certificates Table
 * 
 * Stores user ESG certificates generated from CO2 savings.
 * Includes Merkle proof for verifiable audit trails.
 */

-- Create esg_certificates table
CREATE TABLE IF NOT EXISTS esg_certificates (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  co2_claimed_g NUMERIC NOT NULL CONSTRAINT co2_positive CHECK (co2_claimed_g >= 0),
  co2_claimed_kg NUMERIC GENERATED ALWAYS AS (co2_claimed_g / 1000.0) STORED,
  region TEXT NOT NULL,
  period TEXT NOT NULL,
  merkle_proof TEXT NOT NULL UNIQUE,
  issued_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  valid_until TIMESTAMP WITH TIME ZONE NOT NULL,
  data_sources JSONB DEFAULT '{}',
  records_sampled INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE esg_certificates ENABLE ROW LEVEL SECURITY;

-- Create RLS policy: Users can view their own certificates
DROP POLICY IF EXISTS "Users can view own ESG certificates" ON esg_certificates;
CREATE POLICY "Users can view own ESG certificates" ON esg_certificates
  FOR SELECT
  USING (user_id = auth.uid());

-- Create RLS policy: Users can insert their own certificates
DROP POLICY IF EXISTS "Users can insert own ESG certificates" ON esg_certificates;
CREATE POLICY "Users can insert own ESG certificates" ON esg_certificates
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_esg_certificates_user_id ON esg_certificates(user_id);
CREATE INDEX IF NOT EXISTS idx_esg_certificates_period ON esg_certificates(period);
CREATE INDEX IF NOT EXISTS idx_esg_certificates_region ON esg_certificates(region);
CREATE INDEX IF NOT EXISTS idx_esg_certificates_issued_date ON esg_certificates(issued_date);
CREATE INDEX IF NOT EXISTS idx_esg_certificates_merkle_proof ON esg_certificates(merkle_proof);

-- Add trigger to update updated_at timestamp
DROP TRIGGER IF EXISTS update_esg_certificates_timestamp ON esg_certificates;
CREATE TRIGGER update_esg_certificates_timestamp
  BEFORE UPDATE ON esg_certificates
  FOR EACH ROW
  EXECUTE FUNCTION update_timestamp();

-- Comment on table and columns
COMMENT ON TABLE esg_certificates IS 'ESG certificates generated from user CO2 savings, with Merkle proof for audit verification';
COMMENT ON COLUMN esg_certificates.merkle_proof IS 'SHA256 Merkle proof for certificate verification (unique for each cert)';
COMMENT ON COLUMN esg_certificates.region IS 'Region code (ES, US, EU, global, etc.) used for grid carbon intensity';
COMMENT ON COLUMN esg_certificates.period IS 'Period covered by certificate (e.g., "2024-Q3", "2024-09", "2024")';
COMMENT ON COLUMN esg_certificates.records_sampled IS 'Number of carbon_logs records included in this certificate';
