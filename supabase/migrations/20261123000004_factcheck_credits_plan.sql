-- ============================================================================
-- MIGRATION: FactCheck credits plan — extender CHECK de plan (2026-11-23)
-- ============================================================================
-- El modelo pay-per-use (O2) usa plan 'credits' para las keys wallet.
-- La constraint original solo admitía free|pro|business|enterprise y
-- rechazaba el insert de ownership → la key se creaba en el sidecar pero
-- no quedaba registrada (wallet huérfana).
-- ============================================================================

ALTER TABLE factcheck_key_owners
  DROP CONSTRAINT IF EXISTS factcheck_key_owners_plan_check;

ALTER TABLE factcheck_key_owners
  ADD CONSTRAINT factcheck_key_owners_plan_check
  CHECK (plan IN ('free', 'pro', 'business', 'enterprise', 'credits'));
