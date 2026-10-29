-- Staging Environment Baseline Schema
-- For: byebut-staging.supabase.co
-- Created: 2024-09-03
-- Purpose: Essential tables for staging environment testing

-- ============================================================================
-- DEVICES TABLES (Core functionality)
-- ============================================================================

-- Main devices table
CREATE TABLE IF NOT EXISTS devices_unified (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  device_type TEXT NOT NULL CHECK (device_type IN ('phone', 'tablet', 'computer', 'smart_tv', 'console')),
  storage_mode TEXT NOT NULL DEFAULT 'cloud' CHECK (storage_mode IN ('local', 'cloud', 'hybrid')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Device telemetry for testing
CREATE TABLE IF NOT EXISTS device_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL REFERENCES devices_unified(device_id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,
  metric_value NUMERIC,
  metadata JSONB DEFAULT '{}'::jsonb,
  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- AUTHENTICATION & VERIFICATION
-- ============================================================================

-- Verification codes for device registration
CREATE TABLE IF NOT EXISTS verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL,
  device_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_codes ENABLE ROW LEVEL SECURITY;

-- Devices policies
CREATE POLICY "Users can view their own devices"
ON devices_unified FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own devices"
ON devices_unified FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own devices"
ON devices_unified FOR UPDATE
USING (auth.uid() = user_id);

-- Device telemetry policies
CREATE POLICY "Users can view their device telemetry"
ON device_telemetry FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their device telemetry"
ON device_telemetry FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Verification codes policies
CREATE POLICY "Users can view their verification codes"
ON verification_codes FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their verification codes"
ON verification_codes FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their verification codes"
ON verification_codes FOR UPDATE
USING (auth.uid() = user_id);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX idx_devices_unified_user_id ON devices_unified(user_id);
CREATE INDEX idx_devices_unified_device_id ON devices_unified(device_id);
CREATE INDEX idx_device_telemetry_device_user ON device_telemetry(device_id, user_id);
CREATE INDEX idx_device_telemetry_recorded_at ON device_telemetry(recorded_at);
CREATE INDEX idx_verification_codes_code ON verification_codes(code);
CREATE INDEX idx_verification_codes_expires_at ON verification_codes(expires_at);

-- ============================================================================
-- TEST DATA (Optional - for staging environment)
-- ============================================================================

-- Uncomment to insert test data for staging
/*
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-1111-1111-111111111111',
  'authenticated',
  'authenticated',
  'test-staging@example.com',
  crypt('TestStaging123!', gen_salt('bf')),
  NOW(),
  '{"provider": "email", "providers": ["email"]}',
  '{}',
  NOW(),
  NOW(),
  '',
  '',
  '',
  ''
);

INSERT INTO devices_unified (
  device_id,
  user_id,
  device_type,
  storage_mode,
  metadata
) VALUES (
  'test-device-staging-001',
  '11111111-1111-1111-1111-111111111111',
  'phone',
  'cloud',
  '{"os": "iOS", "version": "17.0", "testing": true, "staging": true}'
);
*/

-- ============================================================================
-- HELPER FUNCTIONS FOR STAGING
-- ============================================================================

-- Function to check if a verification code is valid
CREATE OR REPLACE FUNCTION is_verification_code_valid(
  p_code TEXT,
  p_device_id TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM verification_codes
    WHERE code = p_code
      AND device_id = p_device_id
      AND expires_at > NOW()
      AND used_at IS NULL
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get device stats for monitoring
CREATE OR REPLACE FUNCTION get_staging_device_stats()
RETURNS TABLE(
  total_devices BIGINT,
  online_devices BIGINT,
  by_device_type JSONB,
  by_storage_mode JSONB
) AS $$
BEGIN
  RETURN QUERY
  WITH device_counts AS (
    SELECT
      COUNT(*) as total_devices,
      COUNT(CASE WHEN metadata->>'online' = 'true' THEN 1 END) as online_devices
    FROM devices_unified
  ),
  type_counts AS (
    SELECT
      jsonb_object_agg(
        device_type,
        COUNT(*)
      ) as by_device_type
    FROM devices_unified
    GROUP BY device_type
  ),
  storage_counts AS (
    SELECT
      jsonb_object_agg(
        storage_mode,
        COUNT(*)
      ) as by_storage_mode
    FROM devices_unified
    GROUP BY storage_mode
  )
  SELECT
    dc.total_devices,
    dc.online_devices,
    COALESCE(tc.by_device_type, '{}'::jsonb),
    COALESCE(sc.by_storage_mode, '{}'::jsonb)
  FROM device_counts dc
  CROSS JOIN (SELECT jsonb_object_agg(device_type, count) as by_device_type FROM type_counts) tc
  CROSS JOIN (SELECT jsonb_object_agg(storage_mode, count) as by_storage_mode FROM storage_counts) sc;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- COMMENTS FOR STAGING ENVIRONMENT
-- ============================================================================

COMMENT ON TABLE devices_unified IS 'Staging environment devices table - used for testing 6-week timeline';
COMMENT ON TABLE device_telemetry IS 'Device telemetry data for staging testing';
COMMENT ON TABLE verification_codes IS 'Verification codes for device registration in staging';

COMMENT ON COLUMN devices_unified.storage_mode IS 'Storage mode: local, cloud, or hybrid (for testing)';
COMMENT ON COLUMN devices_unified.metadata IS 'Device metadata including testing flags for staging';

-- ============================================================================
-- STAGING-SPECIFIC CONFIGURATION
-- ============================================================================

-- Set default configuration for staging
ALTER DATABASE postgres SET statement_timeout = '30s';
ALTER DATABASE postgres SET lock_timeout = '10s';
ALTER DATABASE postgres SET idle_in_transaction_session_timeout = '60s';

-- Create read-only role for monitoring
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'staging_monitor') THEN
    CREATE ROLE staging_monitor WITH LOGIN PASSWORD 'monitor_password_here' NOSUPERUSER NOCREATEDB NOCREATEROLE;
    GRANT CONNECT ON DATABASE postgres TO staging_monitor;
    GRANT USAGE ON SCHEMA public TO staging_monitor;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO staging_monitor;
  END IF;
END
$$;