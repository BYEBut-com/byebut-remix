-- Migration: Advisory lock helpers for staking APY distribution
-- Purpose: Provide RPC-callable functions for Postgres advisory locks
--          used by stakingDistributionService.ts for idempotent cron execution
-- Spec: Phase 3 - Token $BYE and Staking APY Distribution

-- Function: Try to acquire an advisory lock (non-blocking)
-- Returns true if lock acquired, false if already held
CREATE OR REPLACE FUNCTION pg_try_advisory_lock_helper(lock_key BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN pg_try_advisory_lock(lock_key);
END;
$$;

-- Function: Release an advisory lock
-- Returns true if lock was released, false if not held
CREATE OR REPLACE FUNCTION pg_advisory_unlock_helper(lock_key BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN pg_advisory_unlock(lock_key);
END;
$$;

-- Grant execute to service_role (used by Express backend via supabaseAdmin)
GRANT EXECUTE ON FUNCTION pg_try_advisory_lock_helper(BIGINT) TO service_role;
GRANT EXECUTE ON FUNCTION pg_advisory_unlock_helper(BIGINT) TO service_role;

-- Comments
COMMENT ON FUNCTION pg_try_advisory_lock_helper IS
  'Non-blocking advisory lock acquisition. Used by staking APY distribution cron to prevent concurrent execution across multiple backend instances.';
COMMENT ON FUNCTION pg_advisory_unlock_helper IS
  'Release a previously acquired advisory lock. Called after staking distribution completes.';
