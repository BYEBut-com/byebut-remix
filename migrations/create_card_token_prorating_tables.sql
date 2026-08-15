-- Migration: Card Tokens and Prorating Tables
-- Description: Tables for card token logging and subscription prorating
-- Created: 2026-08-14

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: card_token_log
-- Logs card token usage for audit and security
CREATE TABLE IF NOT EXISTS card_token_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  external_reference TEXT NOT NULL,
  card_token_id TEXT NOT NULL,
  usage_type TEXT NOT NULL,
  used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  
  CONSTRAINT valid_usage_type CHECK (
    usage_type IN ('family_subscription', 'enterprise_subscription', 'payment')
  )
);

-- Indexes for card_token_log
CREATE INDEX idx_card_token_log_reference ON card_token_log(external_reference);
CREATE INDEX idx_card_token_log_type ON card_token_log(usage_type);
CREATE INDEX idx_card_token_log_used_at ON card_token_log(used_at DESC);

-- Table: subscription_changes
-- Logs subscription plan changes with prorating details
CREATE TABLE IF NOT EXISTS subscription_changes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  old_plan_id TEXT NOT NULL,
  new_plan_id TEXT NOT NULL,
  old_amount DECIMAL(10,2) NOT NULL,
  new_amount DECIMAL(10,2) NOT NULL,
  prorated_amount DECIMAL(10,2) DEFAULT 0,
  credit_amount DECIMAL(10,2) DEFAULT 0,
  enabled_prorating BOOLEAN DEFAULT true,
  change_type TEXT NOT NULL,
  change_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed_at TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT check_positive_amounts CHECK (
    old_amount >= 0 AND new_amount >= 0
  ),
  CONSTRAINT valid_change_type CHECK (
    change_type IN ('upgrade', 'downgrade', 'same_tier')
  )
);

-- Indexes for subscription_changes
CREATE INDEX idx_subscription_changes_subscription ON subscription_changes(subscription_id);
CREATE INDEX idx_subscription_changes_user ON subscription_changes(user_id);
CREATE INDEX idx_subscription_changes_created ON subscription_changes(created_at DESC);
CREATE INDEX idx_subscription_changes_type ON subscription_changes(change_type);

-- Add comments for documentation
COMMENT ON TABLE card_token_log IS 'Audit log for card token usage for security and compliance';
COMMENT ON TABLE subscription_changes IS 'Logs subscription plan changes with prorating details for audit and analytics';

COMMENT ON COLUMN card_token_log.usage_type IS 'Type of usage: family_subscription, enterprise_subscription, or payment';
COMMENT ON COLUMN subscription_changes.prorated_amount IS 'Amount charged/reimbursed for prorating (positive for upgrades, negative for downgrades)';
COMMENT ON COLUMN subscription_changes.credit_amount IS 'Credit amount applied for downgrades (positive)';
COMMENT ON COLUMN subscription_changes.change_type IS 'Type of change: upgrade, downgrade, or same_tier';

-- Row Level Security (RLS) Policies
ALTER TABLE card_token_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_changes ENABLE ROW LEVEL SECURITY;

-- Policy: card_token_log - Service role can manage
CREATE POLICY "Service role can manage card token log"
  ON card_token_log
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: card_token_log - Authenticated users can read own
CREATE POLICY "Users can read own card token logs"
  ON card_token_log
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM subscriptions s
      WHERE s.external_reference = card_token_log.external_reference
      AND s.user_id = auth.uid()
    )
  );

-- Policy: subscription_changes - Service role can manage
CREATE POLICY "Service role can manage subscription changes"
  ON subscription_changes
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: subscription_changes - Users can read own changes
CREATE POLICY "Users can read own subscription changes"
  ON subscription_changes
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Table: card_update_history
-- Logs card updates from Card Updater for audit and security
CREATE TABLE IF NOT EXISTS card_update_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_id TEXT NOT NULL,
  old_card_id TEXT,
  new_card_id TEXT,
  update_type TEXT NOT NULL,
  update_reason TEXT NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_update_type CHECK (
    update_type IN ('automatic', 'manual', 'expiring_warning', 'expired')
  )
);

-- Indexes for card_update_history
CREATE INDEX idx_card_update_history_subscription ON card_update_history(subscription_id);
CREATE INDEX idx_card_update_history_user ON card_update_history(user_id);
CREATE INDEX idx_card_update_history_customer ON card_update_history(customer_id);
CREATE INDEX idx_card_update_history_updated ON card_update_history(updated_at DESC);
CREATE INDEX idx_card_update_history_type ON card_update_history(update_type);

-- Add comments for documentation
COMMENT ON TABLE card_update_history IS 'Logs card updates from Card Updater for audit and security';

COMMENT ON COLUMN card_update_history.update_type IS 'Type of update: automatic, manual, expiring_warning, or expired';
COMMENT ON COLUMN card_update_history.update_reason IS 'Reason for the card update';

-- Row Level Security (RLS) Policies
ALTER TABLE card_update_history ENABLE ROW LEVEL SECURITY;

-- Policy: card_update_history - Service role can manage
CREATE POLICY "Service role can manage card update history"
  ON card_update_history
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy: card_update_history - Users can read own updates
CREATE POLICY "Users can read own card updates"
  ON card_update_history
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Function to get card update statistics
CREATE OR REPLACE FUNCTION get_card_update_stats(startDate TIMESTAMP DEFAULT NULL, endDate TIMESTAMP DEFAULT NULL)
RETURNS TABLE (
  total_updates INTEGER,
  automatic_updates INTEGER,
  manual_updates INTEGER,
  expiring_warnings INTEGER,
  expired_cards INTEGER,
  by_type JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_updates,
    SUM(CASE WHEN update_type = 'automatic' THEN 1 ELSE 0 END)::INTEGER as automatic_updates,
    SUM(CASE WHEN update_type = 'manual' THEN 1 ELSE 0 END)::INTEGER as manual_updates,
    SUM(CASE WHEN update_type = 'expiring_warning' THEN 1 ELSE 0 END)::INTEGER as expiring_warnings,
    SUM(CASE WHEN update_type = 'expired' THEN 1 ELSE 0 END)::INTEGER as expired_cards,
    jsonb_object_agg(update_type, COUNT(*)) as by_type
  FROM card_update_history
  WHERE (startDate IS NULL OR updated_at >= startDate)
    AND (endDate IS NULL OR updated_at <= endDate)
  GROUP BY ();
END;
$$ LANGUAGE plpgsql;

-- Comment on function
COMMENT ON FUNCTION get_card_update_stats IS 'Returns card update statistics for a date range or overall';

-- Grant permissions
GRANT SELECT, INSERT ON card_update_history TO service_role;
GRANT SELECT ON card_update_history TO authenticated;
GRANT EXECUTE ON FUNCTION get_card_update_stats(TIMESTAMP, TIMESTAMP) TO service_role, authenticated;
CREATE OR REPLACE FUNCTION get_card_token_stats(target_date TEXT DEFAULT NULL)
RETURNS TABLE (
  total_tokens INTEGER,
  by_type JSONB,
  success_rate DECIMAL
) AS $$
DECLARE
  total_count INTEGER;
  type_stats JSONB;
BEGIN
  SELECT COUNT(*) INTO total_count 
  FROM card_token_log
  WHERE target_date IS NULL OR DATE(used_at) = target_date::DATE;
  
  SELECT jsonb_object_agg(usage_type, COUNT(*)) INTO type_stats
  FROM card_token_log
  WHERE target_date IS NULL OR DATE(used_at) = target_date::DATE
  GROUP BY usage_type;
  
  RETURN QUERY
  SELECT 
    total_count,
    COALESCE(type_stats, '{}'::jsonb),
    100.0::DECIMAL; -- Success rate would be calculated from token validation results
END;
$$ LANGUAGE plpgsql;

-- Function to get prorating statistics
CREATE OR REPLACE FUNCTION get_prorating_stats(startDate TIMESTAMP DEFAULT NULL, endDate TIMESTAMP DEFAULT NULL)
RETURNS TABLE (
  total_changes INTEGER,
  prorating_enabled INTEGER,
  prorating_rate DECIMAL,
  upgrade_count INTEGER,
  downgrade_count INTEGER,
  avg_prorated_amount DECIMAL,
  total_credit_amount DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_changes,
    SUM(CASE WHEN enabled_prorating THEN 1 ELSE 0 END)::INTEGER as prorating_enabled,
    (SUM(CASE WHEN enabled_prorating THEN 1 ELSE 0 END)::DECIMAL / NULLIF(COUNT(*), 0)) * 100 as prorating_rate,
    SUM(CASE WHEN change_type = 'upgrade' THEN 1 ELSE 0 END)::INTEGER as upgrade_count,
    SUM(CASE WHEN change_type = 'downgrade' THEN 1 ELSE 0 END)::INTEGER as downgrade_count,
    AVG(prorated_amount) as avg_prorated_amount,
    SUM(credit_amount) as total_credit_amount
  FROM subscription_changes
  WHERE (startDate IS NULL OR created_at >= startDate)
    AND (endDate IS NULL OR created_at <= endDate);
END;
$$ LANGUAGE plpgsql;

-- Function to get user's subscription changes
CREATE OR REPLACE FUNCTION get_user_subscription_changes(user_uuid UUID)
RETURNS TABLE (
  change_date TIMESTAMP WITH TIME ZONE,
  change_type TEXT,
  old_amount DECIMAL(10,2),
  new_amount DECIMAL(10,2),
  prorated_amount DECIMAL(10,2),
  credit_amount DECIMAL(10,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    created_at as change_date,
    change_type,
    old_amount,
    new_amount,
    prorated_amount,
    credit_amount
  FROM subscription_changes
  WHERE user_id = user_uuid
  ORDER BY created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Comment on functions
COMMENT ON FUNCTION get_card_token_stats IS 'Returns card token usage statistics for a specific date or overall';
COMMENT ON FUNCTION get_prorating_stats IS 'Returns prorating statistics for a date range or overall';
COMMENT ON FUNCTION get_user_subscription_changes IS 'Returns subscription change history for a specific user';

-- Grant permissions
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT ON card_token_log TO service_role;
GRANT SELECT ON card_token_log TO authenticated;
GRANT SELECT, INSERT ON subscription_changes TO service_role;
GRANT SELECT ON subscription_changes TO authenticated;
GRANT EXECUTE ON FUNCTION get_card_token_stats(TEXT) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_prorating_stats(TIMESTAMP, TIMESTAMP) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_user_subscription_changes(UUID) TO service_role, authenticated;