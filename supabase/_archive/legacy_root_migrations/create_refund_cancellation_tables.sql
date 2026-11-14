-- Migration: Refund and Cancellation Log Tables
-- Description: Tables for logging payment cancellations and refunds for audit purposes
-- Created: 2026-08-14

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: cancellation_log
-- Logs payment cancellations for audit and compliance
CREATE TABLE IF NOT EXISTS cancellation_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  payment_id TEXT NOT NULL,
  reason TEXT,
  original_status TEXT NOT NULL,
  cancelled_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  
  CONSTRAINT valid_cancellation_status CHECK (
    original_status IN ('pending', 'in_process')
  )
);

-- Indexes for cancellation_log
CREATE INDEX idx_cancellation_log_user ON cancellation_log(user_id);
CREATE INDEX idx_cancellation_log_payment ON cancellation_log(payment_id);
CREATE INDEX idx_cancellation_log_date ON cancellation_log(cancelled_at DESC);
CREATE INDEX idx_cancellation_log_status ON cancellation_log(original_status);

-- Table: refund_log
-- Logs payment refunds for audit and compliance
CREATE TABLE IF NOT EXISTS refund_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  payment_id TEXT NOT NULL,
  refund_amount DECIMAL(10,2) NOT NULL,
  original_amount DECIMAL(10,2) NOT NULL,
  reason TEXT,
  refund_type TEXT NOT NULL CHECK (refund_type IN ('total', 'partial')),
  refunded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  
  CONSTRAINT positive_refund_amount CHECK (refund_amount > 0),
  CONSTRAINT refund_not_exceed_original CHECK (refund_amount <= original_amount)
);

-- Indexes for refund_log
CREATE INDEX idx_refund_log_user ON refund_log(user_id);
CREATE INDEX idx_refund_log_subscription ON refund_log(subscription_id);
CREATE INDEX idx_refund_log_payment ON refund_log(payment_id);
CREATE INDEX idx_refund_log_date ON refund_log(refunded_at DESC);
CREATE INDEX idx_refund_log_type ON refund_log(refund_type);

-- Add comments for documentation
COMMENT ON TABLE cancellation_log IS 'Audit log for payment cancellations for compliance and support';
COMMENT ON TABLE refund_log IS 'Audit log for payment refunds (total and partial) for compliance and support';

COMMENT ON COLUMN cancellation_log.original_status IS 'Original payment status before cancellation (pending or in_process)';
COMMENT ON COLUMN cancellation_log.reason IS 'Reason for cancellation provided by user or system';
COMMENT ON COLUMN refund_log.refund_type IS 'Type of refund: total or partial';
COMMENT ON COLUMN refund_log.refund_amount IS 'Amount refunded to customer';
COMMENT ON COLUMN refund_log.original_amount IS 'Original payment transaction amount';

-- Row Level Security (RLS) Policies
ALTER TABLE cancellation_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE refund_log ENABLE ROW LEVEL SECURITY;

-- Policy: cancellation_log - Users can see their own cancellations
CREATE POLICY "Users can see own cancellations"
  ON cancellation_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Policy: cancellation_log - Service role can read all
CREATE POLICY "Service role can read all cancellations"
  ON cancellation_log
  FOR SELECT
  TO service_role
  USING (true);

-- Policy: cancellation_log - Service role can insert
CREATE POLICY "Service role can insert cancellations"
  ON cancellation_log
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Policy: refund_log - Users can see their own refunds
CREATE POLICY "Users can see own refunds"
  ON refund_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Policy: refund_log - Service role can read all
CREATE POLICY "Service role can read all refunds"
  ON refund_log
  FOR SELECT
  TO service_role
  USING (true);

-- Policy: refund_log - Service role can insert
CREATE POLICY "Service role can insert refunds"
  ON refund_log
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Function to get refund statistics for a user
CREATE OR REPLACE FUNCTION get_user_refund_stats(user_uuid UUID)
RETURNS TABLE (
  total_refunds INTEGER,
  total_refund_amount DECIMAL(10,2),
  last_refund_date TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_refunds,
    COALESCE(SUM(refund_amount), 0) as total_refund_amount,
    MAX(refunded_at) as last_refund_date
  FROM refund_log
  WHERE user_id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- Function to get cancellation statistics for a user
CREATE OR REPLACE FUNCTION get_user_cancellation_stats(user_uuid UUID)
RETURNS TABLE (
  total_cancellations INTEGER,
  last_cancellation_date TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_cancellations,
    MAX(cancelled_at) as last_cancellation_date
  FROM cancellation_log
  WHERE user_id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- Comment on functions
COMMENT ON FUNCTION get_user_refund_stats IS 'Returns refund statistics for a specific user';
COMMENT ON FUNCTION get_user_cancellation_stats IS 'Returns cancellation statistics for a specific user';

-- Grant permissions
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT ON cancellation_log TO service_role;
GRANT SELECT ON cancellation_log TO authenticated;
GRANT SELECT, INSERT ON refund_log TO service_role;
GRANT SELECT ON refund_log TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_refund_stats(UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_user_cancellation_stats(UUID) TO service_role, authenticated;