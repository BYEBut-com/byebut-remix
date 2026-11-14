-- Migration: Client Credentials Token Storage
-- Description: Table for storing Mercado Pago client credentials token with automatic renewal
-- Created: 2026-08-14

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: client_credentials_token
-- Stores the current client credentials token for automatic renewal
CREATE TABLE IF NOT EXISTS client_credentials_token (
  id TEXT PRIMARY KEY DEFAULT 'current',
  access_token TEXT NOT NULL,
  expires_in INTEGER NOT NULL,
  scope TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT positive_expires CHECK (expires_in > 0)
);

-- Add comments for documentation
COMMENT ON TABLE client_credentials_token IS 'Stores the current Mercado Pago client credentials token for automatic renewal';
COMMENT ON COLUMN client_credentials_token.id IS 'Fixed ID for single row table (current)';
COMMENT ON COLUMN client_credentials_token.access_token IS 'The access token for Mercado Pago API';
COMMENT ON COLUMN client_credentials_token.expires_in IS 'Token expiration time in seconds (typically 21600 = 6 hours)';
COMMENT ON COLUMN client_credentials_token.expires_at IS 'Token expiration timestamp';
COMMENT ON COLUMN client_credentials_token.scope IS 'OAuth scope granted with the token';

-- Row Level Security (RLS) Policies
ALTER TABLE client_credentials_token ENABLE ROW LEVEL SECURITY;

-- Policy: client_credentials_token - Service role can manage
CREATE POLICY "Service role can manage client credentials token"
  ON client_credentials_token
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Function to get token status
CREATE OR REPLACE FUNCTION get_client_token_status()
RETURNS TABLE (
  valid BOOLEAN,
  expires_at TIMESTAMP WITH TIME ZONE,
  expires_in_seconds INTEGER,
  hours_until_expiry DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    expires_at > NOW() as valid,
    expires_at,
    EXTRACT(EPOCH FROM (expires_at - NOW()))::INTEGER as expires_in_seconds,
    EXTRACT(EPOCH FROM (expires_at - NOW())) / 3600 as hours_until_expiry
  FROM client_credentials_token
  WHERE id = 'current';
END;
$$ LANGUAGE plpgsql;

-- Function to check if token needs refresh
CREATE OR REPLACE FUNCTION token_needs_refresh()
RETURNS BOOLEAN AS $$
DECLARE
  token_record RECORD;
BEGIN
  SELECT * INTO token_record
  FROM client_credentials_token
  WHERE id = 'current'
  LIMIT 1;
  
  IF NOT FOUND THEN
    RETURN TRUE; -- No token exists, needs refresh
  END IF;
  
  -- Return true if token expires in less than 1 hour
  RETURN token_record.expires_at < (NOW() + INTERVAL '1 hour');
END;
$$ LANGUAGE plpgsql;

-- Comment on functions
COMMENT ON FUNCTION get_client_token_status IS 'Returns the current status of the client credentials token';
COMMENT ON FUNCTION token_needs_refresh IS 'Returns true if the token needs to be refreshed (expires in less than 1 hour)';

-- Grant permissions
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE ON client_credentials_token TO service_role;
GRANT EXECUTE ON FUNCTION get_client_token_status() TO service_role;
GRANT EXECUTE ON FUNCTION token_needs_refresh() TO service_role;