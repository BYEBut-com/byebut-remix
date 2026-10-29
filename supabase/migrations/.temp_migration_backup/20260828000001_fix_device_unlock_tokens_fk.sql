-- ByeBut Migration: Fix device_unlock_tokens FK (devices → devices_unified)
-- Created: 2026-08-28
-- Purpose: Update device_unlock_tokens.device_id to reference devices_unified(id)
--          This fixes FK constraint violations when issuing unlock tokens for new devices
--          registered in devices_unified (not legacy devices table).

BEGIN;

-- ============================================================================
-- STEP 1: Verify devices_unified exists and has data
-- ============================================================================
-- (Sanity check — if this fails, something is wrong with previous migrations)

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'devices_unified'
  ) THEN
    RAISE EXCEPTION 'devices_unified table not found! Cannot proceed.';
  END IF;
END $$;

-- ============================================================================
-- STEP 2: Clean up orphaned device_unlock_tokens rows
-- ============================================================================
-- If device_id values don't exist in devices_unified, delete them
-- (This prevents FK constraint failures when we add the constraint)

DELETE FROM public.device_unlock_tokens
WHERE device_id NOT IN (SELECT id FROM public.devices_unified);

-- ============================================================================
-- STEP 3: Drop existing FK constraint (if it exists)
-- ============================================================================
-- The old FK references devices(id), which no longer exists
-- (devices table was dropped in 20260827000002_drop_legacy_tables.sql)

ALTER TABLE public.device_unlock_tokens
  DROP CONSTRAINT IF EXISTS device_unlock_tokens_device_id_fkey;

-- ============================================================================
-- STEP 4: Add new FK constraint to devices_unified
-- ============================================================================

ALTER TABLE public.device_unlock_tokens
  ADD CONSTRAINT device_unlock_tokens_device_id_fkey
  FOREIGN KEY (device_id) REFERENCES public.devices_unified(id)
  ON DELETE CASCADE;

-- ============================================================================
-- STEP 5: Update RLS policies (if any reference old 'devices' table)
-- ============================================================================
-- Verify and update RLS policies that may assume old table structure

DROP POLICY IF EXISTS "Users can view relevant unlock tokens" ON public.device_unlock_tokens;
DROP POLICY IF EXISTS "Service role full access unlock_tokens" ON public.device_unlock_tokens;
DROP POLICY IF EXISTS "service_role_full_access" ON public.device_unlock_tokens;
DROP POLICY IF EXISTS "owner_can_view_own_device_tokens" ON public.device_unlock_tokens;

-- Policy: service_role has full access (backend operations)
CREATE POLICY "service_role_full_access"
  ON public.device_unlock_tokens
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: authenticated users can view tokens for their own devices
CREATE POLICY "owner_can_view_own_device_tokens"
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
-- STEP 6: Verify constraint is in place
-- ============================================================================

DO $$
DECLARE
  v_constraint_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'device_unlock_tokens'
      AND constraint_name = 'device_unlock_tokens_device_id_fkey'
  ) INTO v_constraint_exists;

  IF NOT v_constraint_exists THEN
    RAISE WARNING 'FK constraint device_unlock_tokens_device_id_fkey not found after creation!';
  ELSE
    RAISE NOTICE 'FK constraint device_unlock_tokens_device_id_fkey successfully created';
  END IF;
END $$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.device_unlock_tokens IS
  'Temporary unlock tokens for device emergency access. '
  'device_id references devices_unified (not legacy devices table).';

COMMIT;

