-- Migration: revenue_events table with indices and admin-only RLS

-- Create the revenue_events table
CREATE TABLE IF NOT EXISTS revenue_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (source IN (
    'subscription_family',
    'subscription_enterprise',
    'subscription_school',
    'nft_sale',
    'nft_marketplace_fee',
    'b2b_data_package',
    'carbon_credit',
    'white_label_license',
    'public_api_usage'
  )),
  amount_usd NUMERIC(12, 2) NOT NULL CHECK (amount_usd >= 0),
  amount_bye NUMERIC(18, 6) DEFAULT 0 CHECK (amount_bye >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  event_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indices on source and created_at for query performance
CREATE INDEX IF NOT EXISTS revenue_events_source_idx ON revenue_events(source);
CREATE INDEX IF NOT EXISTS revenue_events_created_at_idx ON revenue_events(created_at);

-- Enable RLS on the table
ALTER TABLE revenue_events ENABLE ROW LEVEL SECURITY;

-- Helper function to check if the current user is an admin
-- This function checks if the current JWT user has admin role
-- Only service_role can bypass RLS, so this is primarily for app-level authorization checks
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  -- Check if current user has admin role in the JWT claims
  -- This assumes the 'role' claim is set to 'admin' for admin users
  RETURN (auth.jwt() ->> 'role')::text = 'admin';
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Policy 1: Only service_role can INSERT into revenue_events
-- Regular app users cannot insert revenue events
CREATE POLICY "revenue_events_insert_service_role_only" ON revenue_events
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Policy 2: Only service_role and admins can SELECT from revenue_events
-- Regular users cannot read revenue events (they are admin-only metrics)
CREATE POLICY "revenue_events_select_admin_only" ON revenue_events
  FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR is_admin()
  );

-- Policy 3: No UPDATE or DELETE for non-service_role
-- Revenue events are immutable after creation
CREATE POLICY "revenue_events_no_update_delete" ON revenue_events
  FOR UPDATE
  USING (FALSE);

CREATE POLICY "revenue_events_no_delete" ON revenue_events
  FOR DELETE
  USING (FALSE);

-- Grant permissions to service_role to manage the table and its policies
GRANT ALL ON revenue_events TO service_role;
GRANT SELECT ON revenue_events TO authenticated;

-- Comment for documentation
COMMENT ON TABLE revenue_events IS 'Consolidated revenue events from all monetization vectors: subscriptions, NFT sales, B2B data packages, carbon credits, etc. Immutable after creation. Only service_role can insert; read access restricted to admins.';
COMMENT ON COLUMN revenue_events.source IS 'Source of revenue: subscription tier, NFT marketplace, B2B data, carbon credits, white-label license, or public API usage';
COMMENT ON COLUMN revenue_events.amount_usd IS 'Revenue amount in USD. Must be non-negative. NUMERIC(12,2) supports up to 9,999,999.99 USD';
COMMENT ON COLUMN revenue_events.amount_bye IS 'Revenue amount in BYE tokens (if applicable). NUMERIC(18,6) supports 18 significant digits with 6 decimal places';
COMMENT ON COLUMN revenue_events.currency IS 'Currency code (default USD). ISO 4217 format recommended';
COMMENT ON COLUMN revenue_events.event_type IS 'Type of event for sub-categorization within source (e.g., "monthly_recurring", "one_time_purchase", "staking_reward")';
COMMENT ON COLUMN revenue_events.reference_id IS 'Reference ID linking to the originating entity (subscription_id, nft_token_id, contract_id, etc.) for traceability and reconciliation';
COMMENT ON COLUMN revenue_events.created_at IS 'Timestamp when the revenue event was recorded in UTC';
