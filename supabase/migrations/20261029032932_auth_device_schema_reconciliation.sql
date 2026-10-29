-- Reconcile device registration against the already-deployed schema.
-- Enrollment secrets are managed only by the trusted server, never by client RLS.

ALTER TABLE public.devices_unified
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS device_name TEXT,
  ADD COLUMN IF NOT EXISTS device_uuid TEXT,
  ADD COLUMN IF NOT EXISTS account_id UUID,
  ADD COLUMN IF NOT EXISTS device_platform TEXT,
  ADD COLUMN IF NOT EXISTS child_profile_id UUID,
  ADD COLUMN IF NOT EXISTS organization_id UUID,
  ADD COLUMN IF NOT EXISTS assigned_member_id UUID,
  ADD COLUMN IF NOT EXISTS agent_version TEXT,
  ADD COLUMN IF NOT EXISTS os_info TEXT,
  ADD COLUMN IF NOT EXISTS hardware_info JSONB,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'offline',
  ADD COLUMN IF NOT EXISTS last_heartbeat TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_ip_address TEXT;

UPDATE public.devices_unified
SET owner_id = COALESCE(owner_id, user_id),
    user_id = COALESCE(user_id, owner_id)
WHERE owner_id IS NULL
   OR user_id IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.devices_unified
    WHERE owner_id IS NULL
       OR user_id IS NULL
       OR owner_id IS DISTINCT FROM user_id
  ) THEN
    RAISE EXCEPTION
      'Cannot reconcile devices_unified: owner_id and user_id must match for every registered device';
  END IF;
END
$$;

ALTER TABLE public.devices_unified
  ALTER COLUMN owner_id SET NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_devices_unified_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.owner_id IS NULL THEN
    NEW.owner_id := NEW.user_id;
  END IF;
  IF NEW.user_id IS NULL THEN
    NEW.user_id := NEW.owner_id;
  END IF;
  IF NEW.owner_id IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION 'owner_id and user_id must identify the same authenticated user'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS devices_unified_sync_owner ON public.devices_unified;
CREATE TRIGGER devices_unified_sync_owner
  BEFORE INSERT OR UPDATE OF owner_id, user_id ON public.devices_unified
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_devices_unified_owner();

DO $$
DECLARE
  constraint_record RECORD;
BEGIN
  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.devices_unified'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%device_type%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.devices_unified DROP CONSTRAINT %I',
      constraint_record.conname
    );
  END LOOP;
END
$$;

ALTER TABLE public.devices_unified
  ADD CONSTRAINT devices_unified_device_type_contract_check
  CHECK (device_type IN ('laptop', 'tv', 'tablet', 'phone', 'other'));

CREATE TABLE IF NOT EXISTS public.device_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrollment_token_hash TEXT NOT NULL UNIQUE,
  manual_code_hash TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'macos', 'linux')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'claimed', 'completed', 'expired', 'revoked')),
  device_id TEXT REFERENCES public.devices_unified(device_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  claimed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_device_enrollments_owner
  ON public.device_enrollments(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_enrollments_expiry
  ON public.device_enrollments(expires_at)
  WHERE status = 'pending';

ALTER TABLE public.device_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS device_enrollments_owner_select ON public.device_enrollments;
DROP POLICY IF EXISTS device_enrollments_owner_insert ON public.device_enrollments;
DROP POLICY IF EXISTS device_enrollments_owner_update ON public.device_enrollments;
DROP POLICY IF EXISTS device_enrollments_service_role_all ON public.device_enrollments;
CREATE POLICY device_enrollments_service_role_all
  ON public.device_enrollments
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

REVOKE ALL ON public.device_enrollments FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.device_enrollments TO service_role;

COMMENT ON TABLE public.device_enrollments IS
  'Short-lived device bootstrap credentials. Token hashes are managed only by trusted server services.';
