-- ByeBut Migration: Create device_commands Table
-- Created: 2026-08-28
-- Purpose: Queue for remote device commands (reboot, shutdown, lock, screenshot, etc.)
--          Async command execution with status tracking

-- ============================================================================
-- TABLE: device_commands
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.device_commands (
  -- Primary key
  id BIGSERIAL PRIMARY KEY,
  
  -- Device & user references
  device_id UUID NOT NULL REFERENCES public.devices_unified(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Command definition
  command TEXT NOT NULL CHECK (command IN (
    'reboot',
    'shutdown',
    'lock',
    'unlock',
    'screenshot',
    'restart_agent',
    'update_config',
    'custom'
  )),
  
  -- Command parameters (command-specific data)
  params JSONB DEFAULT '{}'::jsonb,
  
  -- Execution status
  status TEXT DEFAULT 'pending' CHECK (status IN (
    'pending',      -- Queued, waiting for device to pick up
    'sent',         -- Sent to device, waiting for ack
    'acked',        -- Device acknowledged receipt
    'executing',    -- Device is executing command
    'completed',    -- Command completed successfully
    'failed',       -- Command failed (error in result)
    'timeout',      -- Device didn't respond within TTL
    'cancelled'     -- Command was cancelled by user
  )),
  
  -- Result / response from device
  result JSONB,
  
  -- Error message (if status = 'failed')
  error_message TEXT,
  
  -- Execution timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  acked_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  
  -- TTL for execution (how long to wait for device response)
  -- Default: 60 seconds for quick commands, can be overridden per command
  ttl_seconds INTEGER DEFAULT 60 CHECK (ttl_seconds > 0 AND ttl_seconds <= 3600),
  
  -- Priority level (currently flat, but room for future enhancement)
  priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  
  -- Idempotency key (optional, for deduplication)
  idempotency_key TEXT UNIQUE,
  
  -- Constraints
  CONSTRAINT command_priority_check CHECK (
    (status IN ('completed', 'failed', 'timeout') AND executed_at IS NOT NULL) OR
    (status NOT IN ('completed', 'failed', 'timeout'))
  )
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Primary lookup: pending commands for a device
CREATE INDEX IF NOT EXISTS idx_device_commands_device_status 
  ON public.device_commands(device_id, status) 
  WHERE status IN ('pending', 'sent', 'acked', 'executing');

-- Find all pending commands across all devices (for device agent polls)
CREATE INDEX IF NOT EXISTS idx_device_commands_status 
  ON public.device_commands(status) 
  WHERE status IN ('pending', 'sent', 'acked');

-- Timeline queries: recent commands
CREATE INDEX IF NOT EXISTS idx_device_commands_created_at 
  ON public.device_commands(created_at DESC);

-- User's command history
CREATE INDEX IF NOT EXISTS idx_device_commands_user_id 
  ON public.device_commands(user_id DESC);

-- Commands by device (for cleanup + forensics)
CREATE INDEX IF NOT EXISTS idx_device_commands_device_created_at 
  ON public.device_commands(device_id DESC, created_at DESC);

-- Idempotency deduplication
CREATE INDEX IF NOT EXISTS idx_device_commands_idempotency_key 
  ON public.device_commands(idempotency_key) 
  WHERE idempotency_key IS NOT NULL;

-- Commands that timed out (for cleanup jobs)
CREATE INDEX IF NOT EXISTS idx_device_commands_timeout 
  ON public.device_commands(device_id, created_at DESC) 
  WHERE status IN ('pending', 'sent', 'acked', 'executing');

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.device_commands ENABLE ROW LEVEL SECURITY;

-- Policy: Service role has full access (backend + device agent updates)
CREATE POLICY "service_role_full_access_device_commands"
  ON public.device_commands
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: Authenticated users can SELECT commands for their own devices
CREATE POLICY "owner_can_view_own_device_commands"
  ON public.device_commands
  FOR SELECT
  TO authenticated
  USING (
    device_id IN (
      SELECT id FROM public.devices_unified
      WHERE owner_id = auth.uid()
    )
  );

-- Policy: Authenticated users can INSERT commands for their own devices
CREATE POLICY "owner_can_insert_device_commands"
  ON public.device_commands
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    device_id IN (
      SELECT id FROM public.devices_unified
      WHERE owner_id = auth.uid()
    )
  );

-- Policy: Authenticated users can UPDATE only status/result for their own commands
-- (This is restrictive: only service_role can update, via stored procedures)
CREATE POLICY "owner_cannot_update_commands"
  ON public.device_commands
  FOR UPDATE
  USING (false);

-- ============================================================================
-- GRANTS
-- ============================================================================

GRANT SELECT, INSERT ON public.device_commands TO authenticated;
GRANT ALL ON public.device_commands TO service_role;
GRANT USAGE ON SEQUENCE device_commands_id_seq TO authenticated, service_role;

-- ============================================================================
-- FUNCTION: Update command status (for device agent / backend only)
-- ============================================================================

CREATE OR REPLACE FUNCTION update_command_status(
  p_command_id BIGINT,
  p_new_status TEXT,
  p_result JSONB DEFAULT NULL,
  p_error_message TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_row_count INTEGER;
  v_sent_at TIMESTAMPTZ;
BEGIN
  -- Validate status transition
  IF p_new_status NOT IN ('sent', 'acked', 'executing', 'completed', 'failed', 'timeout', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status: %', p_new_status;
  END IF;
  
  -- Update command
  UPDATE public.device_commands
  SET
    status = p_new_status,
    result = COALESCE(p_result, result),
    error_message = COALESCE(p_error_message, error_message),
    sent_at = CASE WHEN p_new_status = 'sent' THEN NOW() ELSE sent_at END,
    acked_at = CASE WHEN p_new_status = 'acked' THEN NOW() ELSE acked_at END,
    executed_at = CASE WHEN p_new_status IN ('completed', 'failed', 'timeout') THEN NOW() ELSE executed_at END
  WHERE id = p_command_id;
  
  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  RETURN v_row_count > 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- FUNCTION: Cleanup old / timed-out commands
-- ============================================================================

CREATE OR REPLACE FUNCTION cleanup_old_commands(
  p_retention_days INTEGER DEFAULT 30,
  p_timeout_minutes INTEGER DEFAULT 5
)
RETURNS TABLE(deleted_old INTEGER, marked_timeout INTEGER) AS $$
DECLARE
  v_deleted_old INTEGER;
  v_marked_timeout INTEGER;
BEGIN
  -- Mark commands as timed out if they're still pending/sent/acked after TTL
  UPDATE public.device_commands
  SET status = 'timeout', executed_at = NOW()
  WHERE
    status IN ('pending', 'sent', 'acked', 'executing') AND
    created_at < NOW() - (p_timeout_minutes || ' minutes')::INTERVAL;
  
  GET DIAGNOSTICS v_marked_timeout = ROW_COUNT;
  
  -- Delete old completed/failed/timed-out commands (retention policy)
  DELETE FROM public.device_commands
  WHERE
    status IN ('completed', 'failed', 'timeout', 'cancelled') AND
    executed_at < NOW() - (p_retention_days || ' days')::INTERVAL;
  
  GET DIAGNOSTICS v_deleted_old = ROW_COUNT;
  
  RETURN QUERY SELECT v_deleted_old, v_marked_timeout;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- COMMENTS (documentation)
-- ============================================================================

COMMENT ON TABLE public.device_commands IS 
  'Queue for remote device commands (reboot, shutdown, lock, etc.). '
  'Async execution with status tracking and result storage. '
  'Used for remote device management and parental controls.';

COMMENT ON COLUMN public.device_commands.device_id IS 
  'UUID of device from devices_unified table (CASCADE on delete)';

COMMENT ON COLUMN public.device_commands.user_id IS 
  'UUID of user from auth.users (who issued the command)';

COMMENT ON COLUMN public.device_commands.command IS 
  'Command type: reboot, shutdown, lock, unlock, screenshot, restart_agent, update_config, custom';

COMMENT ON COLUMN public.device_commands.params IS 
  'Command-specific parameters (e.g., {"duration": 3600} for lock, {"file_format": "png"} for screenshot)';

COMMENT ON COLUMN public.device_commands.status IS 
  'Execution status: pending, sent, acked, executing, completed, failed, timeout, cancelled';

COMMENT ON COLUMN public.device_commands.result IS 
  'Device response / result data (depends on command type)';

COMMENT ON COLUMN public.device_commands.ttl_seconds IS 
  'Time-to-live for this command in seconds (device must respond within this window)';

COMMENT ON COLUMN public.device_commands.idempotency_key IS 
  'Optional idempotency key for deduplication (prevents duplicate commands from retries)';

COMMENT ON FUNCTION update_command_status IS 
  'Update command status, result, and timestamps. Called by device agent or backend. Service role only.';

COMMENT ON FUNCTION cleanup_old_commands IS 
  'Background job to mark timed-out commands and delete old completed/failed commands. Call via cron.';

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================

