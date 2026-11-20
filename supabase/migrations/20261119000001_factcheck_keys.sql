-- ============================================================================
-- MIGRATION: FactCheck API Keys — self-serve ownership tracking (2026-11-19)
-- ============================================================================
-- Purpose: Track which authenticated user owns each FactCheck API key issued
--          via POST /api/v1/factcheck-keys (self-serve).
--
-- NOTE: the sidecar (rust-prediction-sidecar) owns key VALIDITY in its own
-- SQLite store (fc_api_keys). This table is the Express-side ownership /
-- billing ledger — it does NOT replace the sidecar store.
-- ============================================================================

CREATE TABLE IF NOT EXISTS factcheck_key_owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  api_key TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'free'
    CHECK (plan IN ('free', 'pro', 'business', 'enterprise')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_factcheck_key_owners_user
  ON factcheck_key_owners (user_id) WHERE status = 'active';

ALTER TABLE factcheck_key_owners ENABLE ROW LEVEL SECURITY;

-- Users can read their own keys; writes go through the service role
-- (Express backend) only.
DROP POLICY IF EXISTS factcheck_keys_select_own ON factcheck_key_owners;
CREATE POLICY factcheck_keys_select_own ON factcheck_key_owners
  FOR SELECT USING (auth.uid() = user_id);
