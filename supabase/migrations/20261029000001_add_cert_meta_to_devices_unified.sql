-- Add cert_meta column to devices_unified for certificate storage
-- Migration: 20261029000001
-- Description: Add JSONB column to store certificate metadata (cert_pem, key_pem, issued_at)

ALTER TABLE devices_unified
ADD COLUMN IF NOT EXISTS cert_meta JSONB DEFAULT NULL;

-- Add index for faster certificate lookups
CREATE INDEX IF NOT EXISTS idx_devices_unified_cert_meta ON devices_unified USING GIN (cert_meta);

-- Add comment
COMMENT ON COLUMN devices_unified.cert_meta IS 'Certificate metadata including PEM certificates, keys, and issuance timestamps for device identity certificates';
