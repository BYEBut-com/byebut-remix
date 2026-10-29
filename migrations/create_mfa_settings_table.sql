-- MFA Settings Table
-- Stores multi-factor authentication settings for users
-- Supports TOTP, SMS 2FA, and recovery codes

CREATE TABLE IF NOT EXISTS mfa_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- TOTP Settings
  totp_secret TEXT, -- Encrypted TOTP secret
  totp_enabled BOOLEAN DEFAULT false,
  
  -- SMS 2FA Settings
  sms_phone TEXT, -- Phone number for SMS verification
  sms_code TEXT, -- Hashed SMS verification code
  sms_code_expires_at TIMESTAMPTZ, -- SMS code expiration
  sms_enabled BOOLEAN DEFAULT false,
  
  -- Recovery Codes
  backup_codes TEXT[], -- Array of hashed backup codes
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT unique_user_mfa UNIQUE(user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_mfa_settings_user_id ON mfa_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_mfa_settings_sms_phone ON mfa_settings(sms_phone);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_mfa_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_mfa_settings_updated_at
  BEFORE UPDATE ON mfa_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_mfa_settings_updated_at();

-- Row Level Security (RLS)
ALTER TABLE mfa_settings ENABLE ROW LEVEL SECURITY;

-- Users can only read their own MFA settings
CREATE POLICY "Users can read own MFA settings"
  ON mfa_settings
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own MFA settings
CREATE POLICY "Users can insert own MFA settings"
  ON mfa_settings
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own MFA settings
CREATE POLICY "Users can update own MFA settings"
  ON mfa_settings
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Service role can do everything (for backend operations)
CREATE POLICY "Service role full access"
  ON mfa_settings
  FOR ALL
  USING (auth.role() = 'service_role');

-- Comments
COMMENT ON TABLE mfa_settings IS 'Multi-factor authentication settings for users (TOTP, SMS, recovery codes)';
COMMENT ON COLUMN mfa_settings.totp_secret IS 'Encrypted TOTP secret for authenticator apps';
COMMENT ON COLUMN mfa_settings.backup_codes IS 'Array of hashed backup recovery codes';
COMMENT ON COLUMN mfa_settings.sms_code IS 'Hashed SMS verification code (temporary)';
