-- MVP family enrollment: one-time device bootstrap without exposing the parent's JWT.
CREATE TABLE IF NOT EXISTS public.device_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrollment_token_hash TEXT NOT NULL UNIQUE,
  manual_code_hash TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('windows', 'macos', 'linux')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'completed', 'expired', 'revoked')),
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

CREATE POLICY device_enrollments_owner_select
  ON public.device_enrollments FOR SELECT
  USING (auth.uid() = owner_id);

CREATE POLICY device_enrollments_owner_insert
  ON public.device_enrollments FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY device_enrollments_owner_update
  ON public.device_enrollments FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY device_enrollments_service_role_all
  ON public.device_enrollments FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');

COMMENT ON TABLE public.device_enrollments IS
  'Short-lived bootstrap credentials used to register a family device without exposing the parent JWT.';
