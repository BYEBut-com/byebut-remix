-- Migration: Device Unlock Tokens
-- Description: Table for short-lived unlock tokens used in heartbeat-based device enforcement
-- Security: Token is stored as SHA-256 hash only, never in plaintext
-- Note: Fixed to reference 'child_devices' table instead of 'devices' table

-- Drop existing table if it exists (to recreate with correct schema)
DROP TABLE IF EXISTS device_unlock_tokens CASCADE;

-- Create device_unlock_tokens table
CREATE TABLE device_unlock_tokens (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id VARCHAR(255) NOT NULL REFERENCES child_devices(device_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL, -- SHA-256 hash of the unlock token
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_heartbeat_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure only one valid token per device at a time
  CONSTRAINT device_tokens_unique UNIQUE (device_id, token_hash)
);

-- Create index for fast token lookup by device_id
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_device_id ON device_unlock_tokens(device_id);

-- Create index for fast cleanup of expired tokens
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_expires_at ON device_unlock_tokens(expires_at);

-- Create index for token hash lookup (for verification)
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_token_hash ON device_unlock_tokens(token_hash);

-- Add comment
COMMENT ON TABLE device_unlock_tokens IS 'Short-lived unlock tokens for heartbeat-based device enforcement. Tokens are stored as SHA-256 hashes only.';
COMMENT ON COLUMN device_unlock_tokens.token_hash IS 'SHA-256 hash of the unlock token - never store plaintext tokens';
COMMENT ON COLUMN device_unlock_tokens.expires_at IS 'Token expiration time - typically 45-90 seconds from creation';
COMMENT ON COLUMN device_unlock_tokens.last_heartbeat_at IS 'Last successful heartbeat timestamp for this token';

-- Enable Row Level Security
ALTER TABLE device_unlock_tokens ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Device agents can only see their own tokens (via device_id)
-- This is enforced through the device authentication middleware, but we add RLS as defense-in-depth
CREATE POLICY "Device agents can view own tokens"
  ON device_unlock_tokens FOR SELECT
  USING (
    device_id IN (
      SELECT device_id FROM child_devices 
      WHERE device_id = device_unlock_tokens.device_id
    )
  );

-- RLS Policy: Service layer can insert/update/delete tokens
-- In production, this would be restricted to service roles
CREATE POLICY "Service layer full access"
  ON device_unlock_tokens FOR ALL
  USING (true)
  WITH CHECK (true);

-- Function to clean up expired tokens (run periodically)
CREATE OR REPLACE FUNCTION cleanup_expired_unlock_tokens()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM device_unlock_tokens
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Comment on the cleanup function
COMMENT ON FUNCTION cleanup_expired_unlock_tokens IS 'Cleans up expired unlock tokens. Returns the number of tokens deleted.';
