-- Migration: Create webauthn_passkeys table
-- Purpose: Support WebAuthn/Passkeys authentication for parent users
-- Date: 2026-09-22
-- Integration: Rust Sidecar WebAuthn Engine + Supabase Auth

-- ===================================
-- Table: webauthn_passkeys
-- ===================================
-- Stores WebAuthn passkey credentials linked to Supabase Auth users
-- Credential data is encrypted at rest (via Supabase encryption)

CREATE TABLE IF NOT EXISTS webauthn_passkeys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  counter BIGINT DEFAULT 0,
  device_name TEXT,
  transports TEXT[], -- 'internal', 'usb', 'nfc', 'ble', 'hybrid'
  backup_eligible BOOLEAN DEFAULT false,
  backup_state BOOLEAN DEFAULT false,
  aaguid TEXT, -- Authenticator Attestation GUID
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);

-- Indexes for efficient queries
CREATE INDEX idx_webauthn_passkeys_user ON webauthn_passkeys(user_id);
CREATE INDEX idx_webauthn_passkeys_credential_id ON webauthn_passkeys(credential_id);
CREATE INDEX idx_webauthn_passkeys_last_used ON webauthn_passkeys(last_used_at);

-- ===================================
-- Security: RLS Policies
-- ===================================
-- Users can only see their own passkeys
ALTER TABLE webauthn_passkeys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own passkeys"
  ON webauthn_passkeys
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own passkeys"
  ON webauthn_passkeys
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own passkeys"
  ON webauthn_passkeys
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own passkeys"
  ON webauthn_passkeys
  FOR DELETE
  USING (auth.uid() = user_id);

-- Service role (Rust Sidecar) can manage passkeys
CREATE POLICY "Service role can manage passkeys"
  ON webauthn_passkeys
  FOR ALL
  USING (auth.role() = 'service_role');

-- ===================================
-- Triggers: Update last_used_at
-- ===================================
CREATE OR REPLACE FUNCTION update_webauthn_last_used()
RETURNS TRIGGER AS $$
BEGIN
  NEW.last_used_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER webauthn_passkeys_update_last_used
  BEFORE UPDATE ON webauthn_passkeys
  FOR EACH ROW
  WHEN (OLD.counter IS DISTINCT FROM NEW.counter)
  EXECUTE FUNCTION update_webauthn_last_used();

-- ===================================
-- Grants
-- ===================================
GRANT SELECT, INSERT, UPDATE, DELETE ON webauthn_passkeys TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON webauthn_passkeys TO service_role;

-- ===================================
-- Comments
-- ===================================
COMMENT ON TABLE webauthn_passkeys IS 'Stores WebAuthn passkey credentials for passwordless authentication';
COMMENT ON COLUMN webauthn_passkeys.credential_id IS 'Unique identifier for the passkey credential';
COMMENT ON COLUMN webauthn_passkeys.public_key IS 'COSE key format public key (encrypted at rest)';
COMMENT ON COLUMN webauthn_passkeys.counter IS 'Signature counter to prevent replay attacks';
COMMENT ON COLUMN webauthn_passkeys.transports IS 'Supported transport methods for the authenticator';
COMMENT ON COLUMN webauthn_passkeys.aaguid IS 'Authenticator Attestation GUID for device identification';
