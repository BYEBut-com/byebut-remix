-- Capability: auth_system
-- Purpose: Base tables for OAuth/JWT authentication capability
-- Status: Reference template (inject into generated app schema)

-- Table: auth_tokens
-- Stores refresh tokens and session management
CREATE TABLE IF NOT EXISTS auth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  refresh_token TEXT NOT NULL UNIQUE,
  refresh_token_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  device_fingerprint TEXT,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_auth_tokens_user_id ON auth_tokens(user_id);
CREATE INDEX idx_auth_tokens_expires_at ON auth_tokens(expires_at);
CREATE INDEX idx_auth_tokens_revoked_at ON auth_tokens(revoked_at);

ALTER TABLE auth_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_own_tokens ON auth_tokens
  USING (user_id = auth.uid());

-- Table: auth_sessions
-- Tracks active sessions for security monitoring
CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL UNIQUE,
  device_id TEXT,
  ip_address INET,
  user_agent TEXT,
  last_activity TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_auth_sessions_user_id ON auth_sessions(user_id);
CREATE INDEX idx_auth_sessions_device_id ON auth_sessions(device_id);
CREATE INDEX idx_auth_sessions_expires_at ON auth_sessions(expires_at);

ALTER TABLE auth_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_own_sessions ON auth_sessions
  USING (user_id = auth.uid());

-- Table: auth_mfa_enrollments
-- Multi-factor authentication setup
CREATE TABLE IF NOT EXISTS auth_mfa_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  mfa_type TEXT NOT NULL, -- 'totp' | 'sms' | 'email' | 'webauthn'
  credential TEXT NOT NULL,
  verified BOOLEAN DEFAULT false,
  backup_codes TEXT[], -- encrypted
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_auth_mfa_enrollments_user_id ON auth_mfa_enrollments(user_id);

ALTER TABLE auth_mfa_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_own_mfa ON auth_mfa_enrollments
  USING (user_id = auth.uid());

-- Function: Revoke all tokens for a user (logout all devices)
CREATE OR REPLACE FUNCTION auth_revoke_all_tokens(user_id_param UUID)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE auth_tokens
  SET revoked_at = now()
  WHERE user_id = user_id_param AND revoked_at IS NULL;
  
  DELETE FROM auth_sessions
  WHERE user_id = user_id_param;
END;
$$;

-- Function: Clean up expired tokens (run as cron job)
CREATE OR REPLACE FUNCTION auth_cleanup_expired_tokens()
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM auth_tokens
  WHERE expires_at < now() AND revoked_at < now() - INTERVAL '7 days';
  
  DELETE FROM auth_sessions
  WHERE expires_at < now();
END;
$$;
