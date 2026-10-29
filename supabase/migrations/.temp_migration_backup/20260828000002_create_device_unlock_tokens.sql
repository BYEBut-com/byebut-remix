-- ByeBut Migration: Create device_unlock_tokens Table
-- Created: 2026-08-28
-- Purpose: Create table for temporary unlock tokens (device emergency access)
--          Standalone creation (idempotent). No assumptions about prior state.
--          device_id references devices_unified(id) as UUID.

-- ============================================================================
-- TABLE: device_unlock_tokens
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.device_unlock_tokens (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Foreign key to devices_unified
  device_id UUID NOT NULL REFERENCES public.devices_unified(id) ON DELETE CASCADE,
  
  -- Token storage (SHA-256 hash only, never plaintext)
  token_hash TEXT NOT NULL,
  
  -- Expiration (short TTL: 45-90 seconds typical)
  expires_at TIMESTAMPTZ NOT NULL,
  
  -- Audit timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_heartbeat_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure one token per device at a time
  CONSTRAINT one_token_per_device UNIQUE (device_id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Primary lookup: device_id (queries for current token)
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_device_id 
  ON public.device_unlock_tokens(device_id);

-- Cleanup task: find expired tokens by expires_at
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_expires_at 
  ON public.device_unlock_tokens(expires_at DESC NULLS LAST);

-- Audit trail: tokens by creation time
CREATE INDEX IF NOT EXISTS idx_device_unlock_tokens_created_at 
  ON public.device_unlock_tokens(created_at DESC NULLS LAST);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.device_unlock_tokens ENABLE ROW LEVEL SECURITY;

-- Policy: Service role has full access (backend operations)
CREATE POLICY "service_role_full_access_unlock_tokens"
  ON public.device_unlock_tokens
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: Authenticated users can view tokens only for their own devices
CREATE POLICY "owner_can_view_own_device_unlock_tokens"
  ON public.device_unlock_tokens
  FOR SELECT
  TO authenticated
  USING (
    device_id IN (
      SELECT id FROM public.devices_unified
      WHERE owner_id = auth.uid()
    )
  );

-- ============================================================================
-- GRANTS (follow devices_unified pattern)
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_unlock_tokens TO authenticated;
GRANT ALL ON public.device_unlock_tokens TO service_role;

-- ============================================================================
-- COMMENTS (documentation)
-- ============================================================================

COMMENT ON TABLE public.device_unlock_tokens IS 
  'Temporary unlock tokens for device emergency access. '
  'device_id references devices_unified(id) as UUID. '
  'Tokens are stored as SHA-256 hashes only (never plaintext). '
  'One valid token per device at a time. Automatic cleanup of expired tokens recommended.';

COMMENT ON COLUMN public.device_unlock_tokens.id IS 
  'Token record UUID (not the token itself)';

COMMENT ON COLUMN public.device_unlock_tokens.device_id IS 
  'UUID of device from devices_unified table';

COMMENT ON COLUMN public.device_unlock_tokens.token_hash IS 
  'SHA-256 hash of the random token (plaintext token never stored)';

COMMENT ON COLUMN public.device_unlock_tokens.expires_at IS 
  'Token expiration timestamp (TTL: 45-90 seconds)';

COMMENT ON COLUMN public.device_unlock_tokens.created_at IS 
  'Token creation timestamp (for audit trail)';

COMMENT ON COLUMN public.device_unlock_tokens.last_heartbeat_at IS 
  'Last heartbeat timestamp (updated on each device heartbeat)';

-- ============================================================================
-- FUNCTION: Cleanup expired unlock tokens (for scheduled jobs)
-- ============================================================================

CREATE OR REPLACE FUNCTION cleanup_expired_unlock_tokens()
RETURNS INTEGER AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  DELETE FROM public.device_unlock_tokens
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION cleanup_expired_unlock_tokens IS 
  'Remove expired unlock tokens. Call this periodically via cron or scheduler.';

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
