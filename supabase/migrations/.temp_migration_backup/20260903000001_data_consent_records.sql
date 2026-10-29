-- Migration: data_consent_records table with UNIQUE user_id and RLS
-- Task: 15.1 Migración `data_consent_records` con UNIQUE en user_id y RLS
-- Validates Requirements: 4.2

-- Create the data_consent_records table
CREATE TABLE IF NOT EXISTS data_consent_records (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  consented_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  consent_version  TEXT NOT NULL,
  ip_address       TEXT NOT NULL,
  revoked_at       TIMESTAMPTZ        -- nullable; null means consent is active
);

-- Create index on user_id for RLS enforcement and lookups
CREATE INDEX IF NOT EXISTS data_consent_records_user_id_idx 
  ON data_consent_records(user_id);

-- Create index on revoked_at to find active records efficiently
CREATE INDEX IF NOT EXISTS data_consent_records_revoked_at_idx 
  ON data_consent_records(revoked_at NULLS FIRST) 
  WHERE revoked_at IS NULL;

-- Create index on consented_at for audit trail queries
CREATE INDEX IF NOT EXISTS data_consent_records_consented_at_idx 
  ON data_consent_records(consented_at DESC);

-- Enable Row Level Security
ALTER TABLE data_consent_records ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only SELECT their own consent record
CREATE POLICY data_consent_records_select_own ON data_consent_records
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Only service_role can INSERT new consent records
CREATE POLICY data_consent_records_insert_service_role ON data_consent_records
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Policy: Only service_role can UPDATE consent records (e.g., to set revoked_at)
CREATE POLICY data_consent_records_update_service_role ON data_consent_records
  FOR UPDATE
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

-- Policy: Prevent DELETE (immutable audit trail)
CREATE POLICY data_consent_records_no_delete ON data_consent_records
  FOR DELETE
  USING (false);

-- Add comments to table for documentation
COMMENT ON TABLE data_consent_records IS
  'Consent registry for Data Economy opt-in. One record per user (UNIQUE user_id).
   Requirement 4.2: Records explicit opt-in consent with timestamp, consent version, IP.
   Requirement 4.3: Tracks revocation via revoked_at field.
   Requirement 4.4: This table stores consent audit trail; actual data anonimization happens in application layer.
   Requirement 4.6: Excludes devices with storage_mode=''local'' from data opt-in eligibility (validation in app layer).';

COMMENT ON COLUMN data_consent_records.user_id IS
  'Foreign key to auth.users; UNIQUE constraint ensures one consent record per user';

COMMENT ON COLUMN data_consent_records.consented_at IS
  'Timestamp when user activated opt-in; immutable after insert';

COMMENT ON COLUMN data_consent_records.consent_version IS
  'Version identifier of the consent terms accepted by the user (e.g., "1.0", "1.1")';

COMMENT ON COLUMN data_consent_records.ip_address IS
  'IP address at time of consent activation; stored for audit and fraud detection purposes';

COMMENT ON COLUMN data_consent_records.revoked_at IS
  'Timestamp when user revoked consent; null means consent is currently active.
   Requirement 4.3: Application layer detects non-null revoked_at and stops including user in Data Packages.';
