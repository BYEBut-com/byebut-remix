-- App Secrets Table - Per-app secrets management with AES-256-GCM encryption
-- Stores encrypted secrets for generated applications with scoped access and rotation

CREATE TABLE IF NOT EXISTS app_secrets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  app_id UUID NOT NULL REFERENCES generated_apps(id) ON DELETE CASCADE,
  secret_key TEXT NOT NULL, -- e.g., 'OPENAI_API_KEY', 'STRIPE_SECRET_KEY'
  secret_value_encrypted TEXT NOT NULL, -- AES-256-GCM encrypted value
  secret_value_iv TEXT NOT NULL, -- Initialization vector for AES-GCM
  secret_version INTEGER DEFAULT 1, -- Version for rotation tracking
  scope TEXT NOT NULL DEFAULT 'app' CHECK (scope IN ('app', 'global', 'env')),
  is_active BOOLEAN DEFAULT TRUE,
  expires_at TIMESTAMP WITH TIME ZONE, -- Optional expiration for temporary secrets
  last_rotated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(app_id, secret_key, secret_version)
);

-- Indexes for fast queries
CREATE INDEX idx_app_secrets_app ON app_secrets(app_id);
CREATE INDEX idx_app_secrets_key ON app_secrets(secret_key);
CREATE INDEX idx_app_secrets_active ON app_secrets(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_app_secrets_expires ON app_secrets(expires_at) WHERE expires_at IS NOT NULL;

-- Enable RLS
ALTER TABLE app_secrets ENABLE ROW LEVEL SECURITY;

-- Users can only view secrets for their own apps (SELECT)
CREATE POLICY "Users can only view secrets for their own apps"
  ON app_secrets
  FOR SELECT
  USING (
    app_id IN (
      SELECT id FROM generated_apps WHERE user_id = auth.uid()
    )
  );

-- Users can only create secrets for their own apps (INSERT)
CREATE POLICY "Users can only create secrets for their own apps"
  ON app_secrets
  FOR INSERT
  WITH CHECK (
    app_id IN (
      SELECT id FROM generated_apps WHERE user_id = auth.uid()
    )
  );

-- Users can only update secrets for their own apps (UPDATE)
CREATE POLICY "Users can only update secrets for their own apps"
  ON app_secrets
  FOR UPDATE
  USING (
    app_id IN (
      SELECT id FROM generated_apps WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    app_id IN (
      SELECT id FROM generated_apps WHERE user_id = auth.uid()
    )
  );

-- Users can only delete secrets for their own apps (DELETE)
CREATE POLICY "Users can only delete secrets for their own apps"
  ON app_secrets
  FOR DELETE
  USING (
    app_id IN (
      SELECT id FROM generated_apps WHERE user_id = auth.uid()
    )
  );

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON app_secrets TO authenticated;

-- Function to rotate a secret (increment version, re-encrypt)
CREATE OR REPLACE FUNCTION rotate_app_secret(p_app_id UUID, p_secret_key TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_old_encrypted TEXT;
  v_old_iv TEXT;
  v_decrypted TEXT;
  v_new_encrypted TEXT;
  v_new_iv TEXT;
  v_new_version INTEGER;
  v_new_id UUID;
BEGIN
  -- Get the current active secret
  SELECT secret_value_encrypted, secret_value_iv, secret_version
  INTO v_old_encrypted, v_old_iv, v_new_version
  FROM app_secrets
  WHERE app_id = p_app_id
    AND secret_key = p_secret_key
    AND is_active = TRUE
  LIMIT 1;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active secret found for app_id=%, secret_key=%', p_app_id, p_secret_key;
  END IF;
  
  -- Deactivate old secret
  UPDATE app_secrets
  SET is_active = FALSE
  WHERE app_id = p_app_id
    AND secret_key = p_secret_key
    AND is_active = TRUE;
  
  -- Increment version
  v_new_version := v_new_version + 1;
  
  -- Generate new IV (should be done in application layer)
  v_new_iv := encode(gen_random_bytes(12), 'hex');
  
  -- Re-encrypt with new IV (should be done in application layer)
  -- This is a placeholder - actual encryption happens in the app
  v_new_encrypted := v_old_encrypted; -- Placeholder
  
  -- Insert new secret version
  INSERT INTO app_secrets (app_id, secret_key, secret_value_encrypted, secret_value_iv, secret_version, last_rotated_at)
  VALUES (p_app_id, p_secret_key, v_new_encrypted, v_new_iv, v_new_version, NOW())
  RETURNING id INTO v_new_id;
  
  RETURN v_new_id;
END;
$$;

-- Function to clean up expired secrets
CREATE OR REPLACE FUNCTION cleanup_expired_secrets()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  DELETE FROM app_secrets
  WHERE expires_at < NOW()
    AND is_active = FALSE;
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$;

-- Comment on table
COMMENT ON TABLE app_secrets IS 'Stores encrypted secrets for generated applications with AES-256-GCM encryption, scoped access, and automatic rotation support';
