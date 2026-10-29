-- Migration: bye_token_revenue table for $BYE token revenue tracking
-- Task: Enable USD conversion and integration with billing_ledger
-- Validates Requirements: $BYE token revenue tracking, multi-currency billing, ledger integration

-- Create the bye_token_revenue table
CREATE TABLE IF NOT EXISTS bye_token_revenue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES bye_token_transactions(id) ON DELETE CASCADE,
  amount_bye NUMERIC(18, 6) NOT NULL CHECK (amount_bye >= 0),
  amount_usd NUMERIC(12, 6) NOT NULL CHECK (amount_usd >= 0),
  pricing_id UUID NOT NULL REFERENCES bye_token_pricing(id),
  ledger_entry_id UUID REFERENCES billing_ledger(id),  -- Optional: if converted to USD
  conversion_rate NUMERIC(12, 6) NOT NULL,              -- USD per $BYE at time of conversion
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Ensure one revenue entry per transaction
  CONSTRAINT unique_transaction_revenue UNIQUE (transaction_id)
);

-- Create index on user_id for revenue queries
CREATE INDEX IF NOT EXISTS bye_token_revenue_user_id_idx
  ON bye_token_revenue(user_id);

-- Create index on transaction_id for lookups
CREATE INDEX IF NOT EXISTS bye_token_revenue_transaction_id_idx
  ON bye_token_revenue(transaction_id);

-- Create index on ledger_entry_id for USD reconciliation
CREATE INDEX IF NOT EXISTS bye_token_revenue_ledger_entry_id_idx
  ON bye_token_revenue(ledger_entry_id) WHERE ledger_entry_id IS NOT NULL;

-- Create index on created_at for time-range revenue reports
CREATE INDEX IF NOT EXISTS bye_token_revenue_created_at_idx
  ON bye_token_revenue(created_at DESC);

-- Enable Row Level Security
ALTER TABLE bye_token_revenue ENABLE ROW LEVEL SECURITY;

-- Policy: Users can SELECT their own revenue
CREATE POLICY bye_token_revenue_select_own ON bye_token_revenue
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Only service_role can INSERT
CREATE POLICY bye_token_revenue_insert_service_role ON bye_token_revenue
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Policy: Only service_role or admin can SELECT all
CREATE POLICY bye_token_revenue_select_service_role_or_admin ON bye_token_revenue
  FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR (auth.jwt() ->> 'role')::text = 'admin'
  );

-- Policy: Prevent UPDATE (revenue history is immutable)
CREATE POLICY bye_token_revenue_no_update ON bye_token_revenue
  FOR UPDATE
  USING (false);

-- Policy: Prevent DELETE (revenue history is immutable)
CREATE POLICY bye_token_revenue_no_delete ON bye_token_revenue
  FOR DELETE
  USING (false);

-- Add comment to table for documentation
COMMENT ON TABLE bye_token_revenue IS
  'Revenue tracking for $BYE token transactions with USD conversion.
   Each row represents the USD value of a $BYE token transaction at the time it occurred.
   Immutable log - used for revenue reporting and integration with billing_ledger.
   If ledger_entry_id is set, the $BYE revenue has been converted to USD and recorded in billing_ledger.';

COMMENT ON COLUMN bye_token_revenue.amount_bye IS
  'Amount of $BYE tokens from the original transaction.';

COMMENT ON COLUMN bye_token_revenue.amount_usd IS
  'USD value of the $BYE tokens at the conversion rate.';

COMMENT ON COLUMN bye_token_revenue.pricing_id IS
  'Reference to the pricing entry used for conversion.';

COMMENT ON COLUMN bye_token_revenue.ledger_entry_id IS
  'Optional reference to billing_ledger if this revenue was converted to USD.';

COMMENT ON COLUMN bye_token_revenue.conversion_rate IS
  'Conversion rate used (USD per $BYE). Should match pricing_id.price_usd.';

-- Function to create revenue entry from token transaction
CREATE OR REPLACE FUNCTION create_bye_revenue_entry(
  p_transaction_id UUID,
  p_user_id UUID,
  p_amount_bye NUMERIC(18, 6)
)
RETURNS UUID AS $$
DECLARE
  v_pricing_id UUID;
  v_price_usd NUMERIC(12, 6);
  v_amount_usd NUMERIC(12, 6);
  v_revenue_id UUID;
BEGIN
  -- Get current pricing
  SELECT id, price_usd INTO v_pricing_id, v_price_usd
  FROM bye_token_pricing
  WHERE effective_from <= now()
  AND (effective_to IS NULL OR effective_to > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  IF v_pricing_id IS NULL THEN
    RAISE EXCEPTION 'No active pricing found for $BYE token';
  END IF;

  -- Calculate USD value
  v_amount_usd := p_amount_bye * v_price_usd;

  -- Insert revenue entry
  INSERT INTO bye_token_revenue (
    user_id,
    transaction_id,
    amount_bye,
    amount_usd,
    pricing_id,
    conversion_rate
  ) VALUES (
    p_user_id,
    p_transaction_id,
    p_amount_bye,
    v_amount_usd,
    v_pricing_id,
    v_price_usd
  ) RETURNING id INTO v_revenue_id;

  RETURN v_revenue_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get total revenue for a user in a time range
CREATE OR REPLACE FUNCTION get_user_bye_revenue(
  p_user_id UUID,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  total_bye NUMERIC(18, 6),
  total_usd NUMERIC(12, 6),
  transaction_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COALESCE(SUM(amount_bye), 0) as total_bye,
    COALESCE(SUM(amount_usd), 0) as total_usd,
    COUNT(*) as transaction_count
  FROM bye_token_revenue
  WHERE user_id = p_user_id
  AND (p_start_date IS NULL OR created_at >= p_start_date)
  AND (p_end_date IS NULL OR created_at <= p_end_date);
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to convert $BYE revenue to USD billing ledger entry
CREATE OR REPLACE FUNCTION convert_bye_to_billing_ledger(
  p_revenue_id UUID,
  p_customer_id TEXT,
  p_billing_cycle TEXT DEFAULT 'one_time'
)
RETURNS UUID AS $$
DECLARE
  v_ledger_id UUID;
  v_revenue RECORD;
BEGIN
  -- Get revenue entry
  SELECT * INTO v_revenue
  FROM bye_token_revenue
  WHERE id = p_revenue_id;

  IF v_revenue IS NULL THEN
    RAISE EXCEPTION 'Revenue entry not found';
  END IF;

  IF v_revenue.ledger_entry_id IS NOT NULL THEN
    -- Already converted, return existing ledger entry
    RETURN v_revenue.ledger_entry_id;
  END IF;

  -- Insert into billing_ledger
  INSERT INTO billing_ledger (
    provider,
    customer_id,
    provider_reference_id,
    amount_usd,
    currency,
    billing_cycle,
    status,
    is_recurring,
    period_start,
    period_end,
    approved_at
  ) VALUES (
    'manual',  -- $BYE conversions are manual until we have automated oracle
    p_customer_id,
    'BYE-' || v_revenue.transaction_id::TEXT,
    v_revenue.amount_usd,
    'USD',
    p_billing_cycle,
    'approved',
    FALSE,
    v_revenue.created_at,
    v_revenue.created_at + INTERVAL '1 day',
    now()
  ) RETURNING id INTO v_ledger_id;

  -- Update revenue entry with ledger reference
  UPDATE bye_token_revenue
  SET ledger_entry_id = v_ledger_id
  WHERE id = p_revenue_id;

  RETURN v_ledger_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION create_bye_revenue_entry TO service_role;
GRANT EXECUTE ON FUNCTION get_user_bye_revenue TO authenticated;
GRANT EXECUTE ON FUNCTION get_current_bye_price TO authenticated;
GRANT EXECUTE ON FUNCTION get_bye_price_at TO authenticated;
GRANT EXECUTE ON FUNCTION convert_bye_to_billing_ledger TO service_role;

-- Grant table permissions to service_role
GRANT SELECT, INSERT ON bye_token_revenue TO service_role;
GRANT SELECT ON bye_token_revenue TO authenticated;
