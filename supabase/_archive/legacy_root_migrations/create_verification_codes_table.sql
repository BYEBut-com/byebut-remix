-- Verification Codes Table
-- Used for email/phone verification, password reset, and other verification flows

CREATE TABLE IF NOT EXISTS verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  code VARCHAR(10) NOT NULL,
  purpose VARCHAR(50) NOT NULL CHECK (purpose IN ('parental_verification', 'account_recovery', 'email_change', 'email_verification', 'phone_verification', 'password_reset', 'two_factor')),
  device_id VARCHAR(255),
  ip_address VARCHAR(45),
  user_agent TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE,
  locked_until TIMESTAMP WITH TIME ZONE,
  failed_attempts INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_verification_codes_user_id ON verification_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_codes_email ON verification_codes(email);
CREATE INDEX IF NOT EXISTS idx_verification_codes_purpose ON verification_codes(purpose);
CREATE INDEX IF NOT EXISTS idx_verification_codes_expires_at ON verification_codes(expires_at);
CREATE INDEX IF NOT EXISTS idx_verification_codes_locked_until ON verification_codes(locked_until);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_verification_codes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update updated_at
CREATE TRIGGER verification_codes_updated_at
  BEFORE UPDATE ON verification_codes
  FOR EACH ROW
  EXECUTE FUNCTION update_verification_codes_updated_at();

-- Function to clean up expired verification codes
CREATE OR REPLACE FUNCTION cleanup_expired_verification_codes()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM verification_codes
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Comment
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
