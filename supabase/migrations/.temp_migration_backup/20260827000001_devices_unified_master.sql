-- ByeBut Master Migration: devices_unified + RLS
-- Created: 2026-08-27
-- Purpose: Single source of truth for all device types (laptop, TV, tablet, phone)
-- Replaces: devices, child_devices, smart_tv_devices (deprecated)

-- ============================================================================
-- TABLE: devices_unified
-- ============================================================================

CREATE TABLE IF NOT EXISTS devices_unified (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Device identification
  device_id TEXT UNIQUE NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('laptop', 'tv', 'tablet', 'phone', 'other')),
  device_name TEXT,
  
  -- Ownership & relationships
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  child_profile_id UUID, -- References profiles(id) when that table exists
  organization_id UUID, -- References organizations(id) when that table exists
  
  -- Storage mode (privacy control)
  storage_mode TEXT DEFAULT 'local' CHECK (storage_mode IN ('local', 'cloud', 'hybrid')),
  
  -- Device status
  status TEXT DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'locked', 'suspended')),
  last_heartbeat TIMESTAMPTZ,
  last_ip_address INET,
  
  -- Device metadata (flexible JSONB for device-specific info)
  metadata JSONB DEFAULT '{}'::jsonb,
  
  -- Agent information
  agent_version TEXT,
  os_info TEXT,
  hardware_info JSONB DEFAULT '{}'::jsonb,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT device_id_format CHECK (device_id ~ '^[a-zA-Z0-9_-]+$'),
  CONSTRAINT one_owner CHECK (
    (owner_id IS NOT NULL AND child_profile_id IS NULL) OR
    (owner_id IS NOT NULL AND child_profile_id IS NOT NULL)
  )
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Primary lookup patterns
CREATE INDEX idx_devices_owner ON devices_unified(owner_id);
CREATE INDEX idx_devices_child_profile ON devices_unified(child_profile_id) WHERE child_profile_id IS NOT NULL;
CREATE INDEX idx_devices_organization ON devices_unified(organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_devices_device_id ON devices_unified(device_id);

-- Status and activity monitoring
CREATE INDEX idx_devices_status ON devices_unified(status) WHERE status != 'offline';
CREATE INDEX idx_devices_last_heartbeat ON devices_unified(last_heartbeat DESC NULLS LAST);
CREATE INDEX idx_devices_storage_mode ON devices_unified(storage_mode) WHERE storage_mode != 'local';

-- Composite index for common queries
CREATE INDEX idx_devices_owner_status ON devices_unified(owner_id, status);

-- JSONB indexes for metadata queries (add as needed)
CREATE INDEX idx_devices_metadata_gin ON devices_unified USING GIN (metadata);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;

-- Policy: Users can see only their own devices
CREATE POLICY "users_select_own_devices"
  ON devices_unified
  FOR SELECT
  USING (auth.uid() = owner_id);

-- Policy: Users can insert only their own devices
CREATE POLICY "users_insert_own_devices"
  ON devices_unified
  FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

-- Policy: Users can update only their own devices
CREATE POLICY "users_update_own_devices"
  ON devices_unified
  FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- Policy: Users can delete only their own devices
CREATE POLICY "users_delete_own_devices"
  ON devices_unified
  FOR DELETE
  USING (auth.uid() = owner_id);

-- Policy: Service role bypass (for backend operations with service key)
CREATE POLICY "service_role_all_devices"
  ON devices_unified
  FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ============================================================================
-- TRIGGER: Auto-update updated_at
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_devices_unified_updated_at
  BEFORE UPDATE ON devices_unified
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- FUNCTION: Register or update device (upsert)
-- ============================================================================

CREATE OR REPLACE FUNCTION register_device(
  p_device_id TEXT,
  p_device_type TEXT,
  p_owner_id UUID,
  p_device_name TEXT DEFAULT NULL,
  p_child_profile_id UUID DEFAULT NULL,
  p_storage_mode TEXT DEFAULT 'local',
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_agent_version TEXT DEFAULT NULL,
  p_os_info TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_device_uuid UUID;
BEGIN
  INSERT INTO devices_unified (
    device_id,
    device_type,
    owner_id,
    device_name,
    child_profile_id,
    storage_mode,
    metadata,
    agent_version,
    os_info,
    status,
    last_heartbeat
  ) VALUES (
    p_device_id,
    p_device_type,
    p_owner_id,
    COALESCE(p_device_name, p_device_type || '-' || substring(p_device_id, 1, 8)),
    p_child_profile_id,
    p_storage_mode,
    p_metadata,
    p_agent_version,
    p_os_info,
    'online',
    NOW()
  )
  ON CONFLICT (device_id) DO UPDATE SET
    device_name = COALESCE(EXCLUDED.device_name, devices_unified.device_name),
    child_profile_id = COALESCE(EXCLUDED.child_profile_id, devices_unified.child_profile_id),
    storage_mode = COALESCE(EXCLUDED.storage_mode, devices_unified.storage_mode),
    metadata = devices_unified.metadata || EXCLUDED.metadata,
    agent_version = COALESCE(EXCLUDED.agent_version, devices_unified.agent_version),
    os_info = COALESCE(EXCLUDED.os_info, devices_unified.os_info),
    status = 'online',
    last_heartbeat = NOW(),
    updated_at = NOW()
  RETURNING id INTO v_device_uuid;
  
  RETURN v_device_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- FUNCTION: Update device heartbeat
-- ============================================================================

CREATE OR REPLACE FUNCTION update_device_heartbeat(
  p_device_id TEXT,
  p_ip_address INET DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_row_count INTEGER;
BEGIN
  UPDATE devices_unified
  SET
    last_heartbeat = NOW(),
    last_ip_address = COALESCE(p_ip_address, last_ip_address),
    status = 'online',
    updated_at = NOW()
  WHERE device_id = p_device_id;
  
  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  RETURN v_row_count > 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- FUNCTION: Mark offline devices (run via cron or scheduler)
-- ============================================================================

CREATE OR REPLACE FUNCTION mark_offline_devices(
  p_timeout_minutes INTEGER DEFAULT 5
)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE devices_unified
  SET status = 'offline', updated_at = NOW()
  WHERE
    status = 'online' AND
    last_heartbeat < NOW() - (p_timeout_minutes || ' minutes')::INTERVAL;
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- GRANTS (for authenticated users and service role)
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON devices_unified TO authenticated;
GRANT ALL ON devices_unified TO service_role;

-- ============================================================================
-- COMMENTS (documentation)
-- ============================================================================

COMMENT ON TABLE devices_unified IS 'Unified device table for all device types (laptop, TV, tablet, phone). Replaces legacy devices, child_devices, and smart_tv_devices tables.';
COMMENT ON COLUMN devices_unified.storage_mode IS 'Privacy control: local (no sync), cloud (full sync), hybrid (selective sync)';
COMMENT ON COLUMN devices_unified.metadata IS 'Flexible JSONB for device-specific info (screen_time_limits, parental_controls, etc.)';
COMMENT ON FUNCTION register_device IS 'Upsert device registration with automatic online status and heartbeat';
COMMENT ON FUNCTION update_device_heartbeat IS 'Update device last_heartbeat and mark as online';
COMMENT ON FUNCTION mark_offline_devices IS 'Background job to mark devices offline after timeout';

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
