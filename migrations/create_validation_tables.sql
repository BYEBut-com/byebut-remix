-- Migration: Multi-Country Document Validation Tables
-- Description: Tables for document validation, caching, and audit logging
-- Created: 2026-08-14

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: identification_types_cache
-- Caches Mercado Pago identification types by country to reduce API calls
CREATE TABLE IF NOT EXISTS identification_types_cache (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  country_code TEXT NOT NULL,
  document_type_id TEXT NOT NULL,
  document_type_name TEXT NOT NULL,
  min_length INTEGER NOT NULL,
  max_length INTEGER NOT NULL,
  cached_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() + INTERVAL '24 hours',
  
  CONSTRAINT unique_country_type UNIQUE (country_code, document_type_id),
  CONSTRAINT valid_country_code CHECK (
    country_code IN ('AR', 'BR', 'CL', 'CO', 'PE', 'UY')
  ),
  CONSTRAINT valid_lengths CHECK (
    min_length > 0 AND max_length >= min_length
  )
);

-- Indexes for identification_types_cache
CREATE INDEX idx_identification_cache_country ON identification_types_cache(country_code);
CREATE INDEX idx_identification_cache_expires ON identification_types_cache(expires_at);
CREATE INDEX idx_identification_cache_type ON identification_types_cache(document_type_id);

-- Table: document_access_log
-- Audit log for document access events (GDPR/LGPD compliance)
CREATE TABLE IF NOT EXISTS document_access_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  country_code TEXT NOT NULL,
  document_type TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view', 'update', 'validate')),
  document_number TEXT NOT NULL, -- Encrypted
  accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  
  CONSTRAINT valid_log_country_code CHECK (
    country_code IN ('AR', 'BR', 'CL', 'CO', 'PE', 'UY', 'UNKNOWN')
  )
);

-- Indexes for document_access_log
CREATE INDEX idx_document_log_user ON document_access_log(user_id);
CREATE INDEX idx_document_log_country ON document_access_log(country_code);
CREATE INDEX idx_document_log_action ON document_access_log(action);
CREATE INDEX idx_document_log_accessed_at ON document_access_log(accessed_at);
CREATE INDEX idx_document_log_user_country ON document_access_log(user_id, country_code);

-- Add comments for documentation
COMMENT ON TABLE identification_types_cache IS 'Cache of Mercado Pago identification types by country to reduce API calls';
COMMENT ON TABLE document_access_log IS 'Audit log for document access events for compliance (GDPR/LGPD)';

COMMENT ON COLUMN identification_types_cache.country_code IS 'ISO 3166-1 alpha-2 country code (AR, BR, CL, CO, PE, UY)';
COMMENT ON COLUMN identification_types_cache.document_type_id IS 'Mercado Pago document type ID (e.g., CI, DNI, RUT, CPF)';
COMMENT ON COLUMN identification_types_cache.expires_at IS 'Cache expiration time - records expire after 24 hours';

COMMENT ON COLUMN document_access_log.document_number IS 'Encrypted document number for security';
COMMENT ON COLUMN document_access_log.action IS 'Type of access: view, update, or validate';
COMMENT ON COLUMN document_access_log.ip_address IS 'Client IP address for audit trail';

-- Row Level Security (RLS) Policies
ALTER TABLE identification_types_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_access_log ENABLE ROW LEVEL SECURITY;

-- Policy: identification_types_cache - Public read access for authenticated users
CREATE POLICY "Allow read access to identification cache"
  ON identification_types_cache
  FOR SELECT
  TO authenticated
  USING (true);

-- Policy: identification_types_cache - Service role can write
CREATE POLICY "Allow service role to manage cache"
  ON identification_types_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: document_access_log - Users can only see their own logs
CREATE POLICY "Users can see own document logs"
  ON document_access_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Policy: document_access_log - Service role can read all
CREATE POLICY "Service role can read all document logs"
  ON document_access_log
  FOR SELECT
  TO service_role
  USING (true);

-- Policy: document_access_log - Service role can insert
CREATE POLICY "Service role can insert document logs"
  ON document_access_log
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Function to clean expired cache entries
CREATE OR REPLACE FUNCTION clean_expired_identification_cache()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM identification_types_cache
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Comment on function
COMMENT ON FUNCTION clean_expired_identification_cache() IS 'Cleans expired identification type cache entries. Returns count of deleted rows.';

-- Grant permissions
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON identification_types_cache TO service_role;
GRANT SELECT ON identification_types_cache TO authenticated;
GRANT SELECT, INSERT ON document_access_log TO service_role;
GRANT SELECT ON document_access_log TO authenticated;
GRANT EXECUTE ON FUNCTION clean_expired_identification_cache() TO service_role;