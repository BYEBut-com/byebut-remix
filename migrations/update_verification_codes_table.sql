-- Update verification_codes table to match service expectations

-- Drop old columns that don't match the service
ALTER TABLE verification_codes DROP COLUMN IF EXISTS type;
ALTER TABLE verification_codes DROP COLUMN IF EXISTS identifier;
ALTER TABLE verification_codes DROP COLUMN IF EXISTS max_attempts;

-- Add new columns that the service expects
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS email VARCHAR(255) NOT NULL;
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS purpose VARCHAR(50) NOT NULL CHECK (purpose IN ('parental_verification', 'account_recovery', 'email_change', 'email_verification', 'phone_verification', 'password_reset', 'two_factor'));
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS device_id VARCHAR(255);
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45);
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS user_agent TEXT;
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP WITH TIME ZONE;
ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS failed_attempts INTEGER DEFAULT 0;

-- Make email NOT NULL (this might fail if there are existing records, so we'll handle it)
-- First, set a default email for existing records
UPDATE verification_codes SET email = COALESCE(identifier, 'unknown@example.com') WHERE email IS NULL;

-- Drop old indexes
DROP INDEX IF EXISTS idx_verification_codes_identifier;
DROP INDEX IF EXISTS idx_verification_codes_type;

-- Create new indexes
CREATE INDEX IF NOT EXISTS idx_verification_codes_email ON verification_codes(email);
CREATE INDEX IF NOT EXISTS idx_verification_codes_purpose ON verification_codes(purpose);
CREATE INDEX IF NOT EXISTS idx_verification_codes_locked_until ON verification_codes(locked_until);

-- Drop old trigger
DROP TRIGGER IF EXISTS verification_codes_updated_at ON verification_codes;

-- Update comments
COMMENT ON TABLE verification_codes IS 'Stores verification codes for email/phone verification, password reset, and 2FA';
COMMENT ON COLUMN verification_codes.purpose IS 'Purpose of verification: parental_verification, account_recovery, email_change, email_verification, phone_verification, password_reset, two_factor';
COMMENT ON COLUMN verification_codes.email IS 'Email address being verified';
COMMENT ON COLUMN verification_codes.failed_attempts IS 'Number of failed verification attempts';
COMMENT ON COLUMN verification_codes.locked_until IS 'Timestamp until which the account is locked due to failed attempts';

-- RPC Function: generate_verification_code
CREATE OR REPLACE FUNCTION generate_verification_code(
  email_param VARCHAR(255),
  purpose_param VARCHAR(50) DEFAULT 'parental_verification',
  device_id_param VARCHAR(255) DEFAULT NULL,
  user_id_param UUID DEFAULT NULL,
  ip_address_param VARCHAR(45) DEFAULT NULL,
  user_agent_param TEXT DEFAULT NULL
)
RETURNS TABLE (
  code VARCHAR(10),
  expires_at TIMESTAMP WITH TIME ZONE
) AS $$
DECLARE
  new_code VARCHAR(10);
  new_expires_at TIMESTAMP WITH TIME ZONE;
BEGIN
  -- Generate 6-digit code
  new_code := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
  new_expires_at := NOW() + INTERVAL '15 minutes';
  
  -- Insert verification code
  INSERT INTO verification_codes (
    email,
    code,
    purpose,
    device_id,
    user_id,
    ip_address,
    user_agent,
    expires_at
  ) VALUES (
    email_param,
    new_code,
    purpose_param,
    device_id_param,
    user_id_param,
    ip_address_param,
    user_agent_param,
    new_expires_at
  );
  
  RETURN QUERY SELECT new_code, new_expires_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC Function: verify_code
CREATE OR REPLACE FUNCTION verify_code(
  email_param VARCHAR(255),
  code_param VARCHAR(10),
  purpose_param VARCHAR(50) DEFAULT 'parental_verification'
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  verification_id UUID
) AS $$
DECLARE
  verification_record verification_codes%ROWTYPE;
  is_locked BOOLEAN;
BEGIN
  -- Check if email is locked
  SELECT EXISTS (
    SELECT 1 FROM verification_codes
    WHERE email = email_param
    AND purpose = purpose_param
    AND locked_until > NOW()
  ) INTO is_locked;
  
  IF is_locked THEN
    RETURN QUERY SELECT FALSE, 'Account is temporarily locked due to too many failed attempts', NULL::UUID;
    RETURN;
  END IF;
  
  -- Get the most recent unused verification code
  SELECT * INTO verification_record
  FROM verification_codes
  WHERE email = email_param
  AND purpose = purpose_param
  AND used_at IS NULL
  AND expires_at > NOW()
  ORDER BY created_at DESC
  LIMIT 1;
  
  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'Invalid or expired verification code', NULL::UUID;
    RETURN;
  END IF;
  
  -- Check if code matches
  IF verification_record.code = code_param THEN
    -- Mark as used
    UPDATE verification_codes
    SET used_at = NOW()
    WHERE id = verification_record.id;
    
    RETURN QUERY SELECT TRUE, 'Verification successful', verification_record.id;
    RETURN;
  ELSE
    -- Increment failed attempts
    UPDATE verification_codes
    SET failed_attempts = failed_attempts + 1,
      locked_until = CASE 
        WHEN failed_attempts + 1 >= 3 THEN NOW() + INTERVAL '5 minutes'
        ELSE NULL
      END
    WHERE id = verification_record.id;
    
    RETURN QUERY SELECT FALSE, 'Invalid verification code', NULL::UUID;
    RETURN;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;