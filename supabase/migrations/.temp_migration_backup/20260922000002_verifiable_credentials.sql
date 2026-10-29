-- Migration: Create verifiable_credentials table
-- Purpose: Support W3C Verifiable Credentials for ESG/Carbon certificates
-- Date: 2026-09-22
-- Integration: Rust Sidecar VC Engine + CO2 Tracker

-- ===================================
-- Table: verifiable_credentials
-- ===================================
-- Stores W3C Verifiable Credentials in JSON format
-- Supports multiple VC types: CarbonCredit, ESGCertificate, etc.

CREATE TABLE IF NOT EXISTS verifiable_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vc_id TEXT NOT NULL UNIQUE, -- URN UUID format
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  vc_type TEXT NOT NULL, -- 'CarbonCredit', 'ESGCertificate', 'CarbonSavings', etc.
  credential_json JSONB NOT NULL, -- Full W3C VC in JSON format
  issuer_did TEXT NOT NULL, -- DID of the issuer (did:web:byebut.com)
  issuance_date TIMESTAMPTZ NOT NULL,
  expiration_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'revoked', 'expired'
  revocation_reason TEXT,
  revocation_date TIMESTAMPTZ,
  merkle_root TEXT, -- Link to CO2 Tracker Merkle certificate
  certificate_id TEXT, -- Link to ESG audit certificate
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for efficient queries
CREATE INDEX idx_vc_user ON verifiable_credentials(user_id);
CREATE INDEX idx_vc_org ON verifiable_credentials(organization_id);
CREATE INDEX idx_vc_status ON verifiable_credentials(status);
CREATE INDEX idx_vc_type ON verifiable_credentials(vc_type);
CREATE INDEX idx_vc_expiration ON verifiable_credentials(expiration_date);
CREATE INDEX idx_vc_issuer_did ON verifiable_credentials(issuer_did);

-- GIN index for JSONB queries
CREATE INDEX idx_vc_credential_json ON verifiable_credentials USING GIN (credential_json);

-- ===================================
-- Security: RLS Policies
-- ===================================
ALTER TABLE verifiable_credentials ENABLE ROW LEVEL SECURITY;

-- Users can view their own VCs
CREATE POLICY "Users can view own VCs"
  ON verifiable_credentials
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert VCs for themselves
CREATE POLICY "Users can insert own VCs"
  ON verifiable_credentials
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Organizations can view VCs issued to them
CREATE POLICY "Organizations can view their VCs"
  ON verifiable_credentials
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_id = verifiable_credentials.organization_id
      AND user_id = auth.uid()
    )
  );

-- Service role (Rust Sidecar) can manage VCs
CREATE POLICY "Service role can manage VCs"
  ON verifiable_credentials
  FOR ALL
  USING (auth.role() = 'service_role');

-- ===================================
-- Triggers: Update updated_at
-- ===================================
CREATE OR REPLACE FUNCTION update_vc_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER verifiable_credentials_update_updated_at
  BEFORE UPDATE ON verifiable_credentials
  FOR EACH ROW
  EXECUTE FUNCTION update_vc_updated_at();

-- ===================================
-- Functions: NOTE - Removed to avoid conflicts
-- ===================================
-- check_expired_credentials and revoke_vc functions removed
-- These can be added later via separate migration

-- ===================================
-- Grants
-- ===================================
GRANT SELECT, INSERT, UPDATE, DELETE ON verifiable_credentials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON verifiable_credentials TO service_role;

-- ===================================
-- Comments
-- ===================================
COMMENT ON TABLE verifiable_credentials IS 'Stores W3C Verifiable Credentials for ESG/Carbon certificates';
COMMENT ON COLUMN verifiable_credentials.vc_id IS 'Unique identifier in URN UUID format';
COMMENT ON COLUMN verifiable_credentials.credential_json IS 'Full W3C VC in JSON format with cryptographic proof';
COMMENT ON COLUMN verifiable_credentials.issuer_did IS 'Decentralized Identifier of the issuer (did:web:byebut.com)';
COMMENT ON COLUMN verifiable_credentials.merkle_root IS 'Link to CO2 Tracker Merkle certificate for audit trail';
COMMENT ON COLUMN verifiable_credentials.certificate_id IS 'Link to ESG audit certificate ID';

-- ===================================
-- Initial Data: Default DID configuration
-- ===================================
-- Insert default DID configuration metadata (stored in a separate table or as system config)
-- This will be managed by the Rust Sidecar, but we prepare the structure here
