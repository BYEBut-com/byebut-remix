-- Verified billing ledger for recurring revenue calculations.
-- This table is the source of truth for approved, provider-backed billing events.
-- Revenue reporting must use this ledger instead of recent raw events or guessed MRR.

CREATE TABLE IF NOT EXISTS billing_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('mercadopago', 'stripe', 'manual')),
  customer_id TEXT NOT NULL,
  subscription_id UUID NULL,
  provider_reference_id TEXT NOT NULL,
  amount_usd NUMERIC(12, 2) NOT NULL CHECK (amount_usd >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'annual', 'one_time')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'approved',
    'paid',
    'active',
    'rejected',
    'refunded',
    'cancelled',
    'expired'
  )),
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  is_refunded BOOLEAN NOT NULL DEFAULT FALSE,
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_reference_id)
);

CREATE INDEX IF NOT EXISTS billing_ledger_status_idx
  ON billing_ledger(status);

CREATE INDEX IF NOT EXISTS billing_ledger_customer_idx
  ON billing_ledger(customer_id);

CREATE INDEX IF NOT EXISTS billing_ledger_created_at_idx
  ON billing_ledger(created_at DESC);

ALTER TABLE billing_ledger ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (auth.jwt() ->> 'role')::text = 'admin';
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE POLICY "billing_ledger_insert_service_role_only"
  ON billing_ledger
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

CREATE POLICY "billing_ledger_select_admin_only"
  ON billing_ledger
  FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR is_admin()
  );

CREATE POLICY "billing_ledger_no_update_delete"
  ON billing_ledger
  FOR UPDATE
  USING (FALSE);

CREATE POLICY "billing_ledger_no_delete"
  ON billing_ledger
  FOR DELETE
  USING (FALSE);

GRANT ALL ON billing_ledger TO service_role;
GRANT SELECT ON billing_ledger TO authenticated;

COMMENT ON TABLE billing_ledger IS 'Immutable, provider-backed billing ledger used to calculate verified MRR/ARR. Only approved or active recurring entries count towards recurring revenue.';
COMMENT ON COLUMN billing_ledger.provider IS 'Provider that originated the billing event';
COMMENT ON COLUMN billing_ledger.customer_id IS 'Customer or user identifier linked to the billing record';
COMMENT ON COLUMN billing_ledger.subscription_id IS 'Subscription record referenced, if available';
COMMENT ON COLUMN billing_ledger.provider_reference_id IS 'Provider-issued identifier for idempotent reconciliation';
COMMENT ON COLUMN billing_ledger.amount_usd IS 'Gross billing amount in USD for the period';
COMMENT ON COLUMN billing_ledger.currency IS 'ISO 4217 currency code';
COMMENT ON COLUMN billing_ledger.billing_cycle IS 'Billing cycle used for recurring revenue normalization';
COMMENT ON COLUMN billing_ledger.status IS 'Lifecycle state of the billing record';
COMMENT ON COLUMN billing_ledger.is_recurring IS 'Whether the entry is part of recurring revenue';
COMMENT ON COLUMN billing_ledger.is_refunded IS 'Whether a refund or credit already removed the entry from recognized revenue';
COMMENT ON COLUMN billing_ledger.period_start IS 'Start of the billable period';
COMMENT ON COLUMN billing_ledger.period_end IS 'End of the billable period';
COMMENT ON COLUMN billing_ledger.approved_at IS 'Timestamp at which the provider approved the transaction';
COMMENT ON COLUMN billing_ledger.created_at IS 'Timestamp when this ledger row was recorded';
