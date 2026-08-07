-- Migration: Add verification columns to user_consents table
-- Purpose: Enable verifiable consent tracking for GDPR/COPPA compliance
-- Date: 2026-08-02

-- Add verification-related columns
ALTER TABLE user_consents 
ADD COLUMN IF NOT EXISTS document_hash TEXT,
ADD COLUMN IF NOT EXISTS verification_method TEXT,
ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS verification_metadata JSONB DEFAULT '{}';

-- Add index on verification_method for faster queries
CREATE INDEX IF NOT EXISTS idx_user_consents_verification_method 
ON user_consents(verification_method);

-- Add index on email_verified for filtering verified consents
CREATE INDEX IF NOT EXISTS idx_user_consents_email_verified 
ON user_consents(email_verified);

-- Add comment for documentation
COMMENT ON COLUMN user_consents.document_hash IS 'Hash of the legal document at time of consent for version verification';
COMMENT ON COLUMN user_consents.verification_method IS 'Method used for verification (email_code, sms, digital_signature, etc.)';
COMMENT ON COLUMN user_consents.email_verified IS 'Whether parental consent email was verified (for COPPA compliance)';
COMMENT ON COLUMN user_consents.verification_metadata IS 'Additional verification data (code sent, timestamp, attempts, etc.)';

-- Update existing records to set default verification method
UPDATE user_consents 
SET verification_method = 'standard_accept',
    verification_metadata = jsonb_build_object(
        'upgraded_from_legacy', true,
        'upgrade_date', NOW()
    )
WHERE verification_method IS NULL;