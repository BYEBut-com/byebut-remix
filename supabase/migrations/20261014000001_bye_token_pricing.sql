-- Migration: bye_token_pricing table for $BYE token pricing
-- Task: Enable USD conversion for $BYE token revenue tracking
-- Validates Requirements: $BYE token revenue tracking, multi-currency billing

-- Create the bye_token_pricing table
CREATE TABLE IF NOT EXISTS bye_token_pricing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  price_usd NUMERIC(12, 6) NOT NULL CHECK (price_usd > 0),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_to TIMESTAMPTZ,
  source TEXT NOT NULL CHECK (source IN ('oracle', 'manual', 'market')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id),
  CONSTRAINT valid_time_range CHECK (
    (effective_to IS NULL) OR (effective_to > effective_from)
  )
);

-- Create index on effective_from for active price lookups
CREATE INDEX IF NOT EXISTS bye_token_pricing_effective_from_idx
  ON bye_token_pricing(effective_from DESC);

-- Create index on effective_to for price history queries
CREATE INDEX IF NOT EXISTS bye_token_pricing_effective_to_idx
  ON bye_token_pricing(effective_to DESC) WHERE effective_to IS NOT NULL;

-- Enable Row Level Security
ALTER TABLE bye_token_pricing ENABLE ROW LEVEL SECURITY;

-- Policy: Only service_role can INSERT new prices
CREATE POLICY bye_token_pricing_insert_service_role ON bye_token_pricing
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Policy: Only service_role or admin can SELECT
CREATE POLICY bye_token_pricing_select_service_role_or_admin ON bye_token_pricing
  FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR (auth.jwt() ->> 'role')::text = 'admin'
  );

-- Policy: Prevent UPDATE (pricing history is immutable)
CREATE POLICY bye_token_pricing_no_update ON bye_token_pricing
  FOR UPDATE
  USING (false);

-- Policy: Prevent DELETE (pricing history is immutable)
CREATE POLICY bye_token_pricing_no_delete ON bye_token_pricing
  FOR DELETE
  USING (false);

-- Add comment to table for documentation
COMMENT ON TABLE bye_token_pricing IS
  'Historical pricing for $BYE token in USD. Each row represents a price point with effective time range.
   Used to convert $BYE token amounts to USD for revenue tracking and billing ledger integration.
   Price history is immutable - new rows are inserted for price changes.';

COMMENT ON COLUMN bye_token_pricing.price_usd IS
  'Price of 1 $BYE token in USD. Must be positive.';

COMMENT ON COLUMN bye_token_pricing.effective_from IS
  'Start timestamp when this price becomes effective.';

COMMENT ON COLUMN bye_token_pricing.effective_to IS
  'End timestamp when this price stops being effective. NULL means price is still current.';

COMMENT ON COLUMN bye_token_pricing.source IS
  'Source of pricing data: oracle (on-chain oracle), manual (admin-set), market (exchange rate).';

COMMENT ON COLUMN bye_token_pricing.created_by IS
  'User who created this price entry (if set manually).';

-- Function to get current $BYE price
CREATE OR REPLACE FUNCTION get_current_bye_price()
RETURNS NUMERIC(12, 6) AS $$
DECLARE
  current_price NUMERIC(12, 6);
BEGIN
  SELECT price_usd INTO current_price
  FROM bye_token_pricing
  WHERE effective_from <= now()
  AND (effective_to IS NULL OR effective_to > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  IF current_price IS NULL THEN
    -- Default price if no pricing data exists
    RETURN 1.0;
  END IF;

  RETURN current_price;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to get $BYE price at a specific timestamp
CREATE OR REPLACE FUNCTION get_bye_price_at(at_timestamp TIMESTAMPTZ)
RETURNS NUMERIC(12, 6) AS $$
DECLARE
  historical_price NUMERIC(12, 6);
BEGIN
  SELECT price_usd INTO historical_price
  FROM bye_token_pricing
  WHERE effective_from <= at_timestamp
  AND (effective_to IS NULL OR effective_to > at_timestamp)
  ORDER BY effective_from DESC
  LIMIT 1;

  IF historical_price IS NULL THEN
    -- Default price if no pricing data exists for timestamp
    RETURN 1.0;
  END IF;

  RETURN historical_price;
END;
$$ LANGUAGE plpgsql STABLE;

-- Insert initial default price
INSERT INTO bye_token_pricing (price_usd, effective_from, source)
VALUES (1.0, now(), 'manual')
ON CONFLICT DO NOTHING;

-- Grant table permissions to service_role
GRANT SELECT, INSERT ON bye_token_pricing TO service_role;
GRANT SELECT ON bye_token_pricing TO authenticated;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_current_bye_price TO authenticated;
GRANT EXECUTE ON FUNCTION get_bye_price_at TO authenticated;
