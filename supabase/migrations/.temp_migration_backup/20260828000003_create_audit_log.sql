-- ByeBut Migration: Create audit_log Table
-- Created: 2026-08-28
-- Purpose: Audit trail for devices_unified changes (register, heartbeat, updates)
--          Tracks who changed what and when for compliance + debugging

-- ============================================================================
-- TABLE: audit_log
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.audit_log (
  -- Primary key
  id BIGSERIAL PRIMARY KEY,
  
  -- Device reference
  device_id UUID NOT NULL REFERENCES public.devices_unified(id) ON DELETE CASCADE,
  
  -- User who made the change (authenticated user or service role)
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Action type
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  
  -- Before/after snapshots (for diffs)
  old_value JSONB,
  new_value JSONB,
  
  -- Context (which API endpoint, device_id, etc.)
  context JSONB DEFAULT '{}'::jsonb,
  
  -- Audit timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT audit_action_context CHECK (
    (action = 'INSERT' AND old_value IS NULL) OR
    (action = 'DELETE' AND new_value IS NULL) OR
    (action = 'UPDATE' AND old_value IS NOT NULL AND new_value IS NOT NULL)
  )
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Primary lookup: device audit history
CREATE INDEX IF NOT EXISTS idx_audit_log_device_id 
  ON public.audit_log(device_id DESC);

-- Find changes by user
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id 
  ON public.audit_log(user_id DESC);

-- Timeline queries: recent changes
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at 
  ON public.audit_log(created_at DESC);

-- Composite: device + time (common query: "what happened to device X in last 24h?")
CREATE INDEX IF NOT EXISTS idx_audit_log_device_created_at 
  ON public.audit_log(device_id DESC, created_at DESC);

-- Action analysis (find all deletes, inserts, etc.)
CREATE INDEX IF NOT EXISTS idx_audit_log_action 
  ON public.audit_log(action) WHERE action IN ('DELETE');

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Policy: Service role has full access (backend operations + audit insertion)
CREATE POLICY "service_role_full_access_audit_log"
  ON public.audit_log
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: Authenticated users can view audit logs only for their own devices
CREATE POLICY "owner_can_view_own_device_audit_log"
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING (
    device_id IN (
      SELECT id FROM public.devices_unified
      WHERE owner_id = auth.uid()
    )
  );

-- ============================================================================
-- GRANTS
-- ============================================================================

GRANT SELECT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;
GRANT USAGE ON SEQUENCE audit_log_id_seq TO authenticated, service_role;

-- ============================================================================
-- FUNCTION: Log device change (called by trigger)
-- ============================================================================

CREATE OR REPLACE FUNCTION log_device_change()
RETURNS TRIGGER AS $$
DECLARE
  v_old_jsonb JSONB;
  v_new_jsonb JSONB;
  v_action TEXT;
BEGIN
  -- Determine action
  v_action := CASE
    WHEN TG_OP = 'INSERT' THEN 'INSERT'
    WHEN TG_OP = 'UPDATE' THEN 'UPDATE'
    WHEN TG_OP = 'DELETE' THEN 'DELETE'
  END;
  
  -- Snapshot before/after
  v_old_jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE row_to_json(OLD) END;
  v_new_jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE row_to_json(NEW) END;
  
  -- Insert audit record
  INSERT INTO public.audit_log (device_id, user_id, action, old_value, new_value, context)
  VALUES (
    CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END,
    COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid),
    v_action,
    v_old_jsonb,
    v_new_jsonb,
    jsonb_build_object(
      'trigger', TG_NAME,
      'operation', TG_OP,
      'table', TG_TABLE_NAME
    )
  );
  
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- NOTE: Trigger creation is optional in this phase.
-- Uncomment when audit logging is fully integrated.
-- CREATE TRIGGER audit_devices_unified_changes
--   AFTER INSERT OR UPDATE OR DELETE ON public.devices_unified
--   FOR EACH ROW
--   EXECUTE FUNCTION log_device_change();

-- ============================================================================
-- COMMENTS (documentation)
-- ============================================================================

COMMENT ON TABLE public.audit_log IS 
  'Audit trail for devices_unified changes. '
  'Records INSERT, UPDATE, DELETE events with before/after snapshots. '
  'Used for compliance, debugging, and forensics.';

COMMENT ON COLUMN public.audit_log.device_id IS 
  'UUID of device from devices_unified table (CASCADE on delete)';

COMMENT ON COLUMN public.audit_log.user_id IS 
  'UUID of user from auth.users (who made the change)';

COMMENT ON COLUMN public.audit_log.action IS 
  'Type of change: INSERT, UPDATE, or DELETE';

COMMENT ON COLUMN public.audit_log.old_value IS 
  'Full row snapshot BEFORE the change (NULL for INSERT)';

COMMENT ON COLUMN public.audit_log.new_value IS 
  'Full row snapshot AFTER the change (NULL for DELETE)';

COMMENT ON COLUMN public.audit_log.context IS 
  'Contextual metadata (trigger name, operation, etc.)';

COMMENT ON FUNCTION log_device_change IS 
  'Trigger function to log changes to devices_unified. '
  'Called after INSERT/UPDATE/DELETE and inserts row into audit_log.';

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================

