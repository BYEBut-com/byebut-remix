-- Create dunning_states table for payment failure recovery management
-- This table tracks the state of subscriptions in the dunning process

CREATE TABLE IF NOT EXISTS dunning_states (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'dunning_in_progress' CHECK (status IN ('active', 'past_due', 'dunning_in_progress', 'dunning_expired', 'cancelled')),
  current_period_end TIMESTAMP WITH TIME ZONE,
  last_payment_date TIMESTAMP WITH TIME ZONE,
  last_payment_amount DECIMAL(10, 2),
  failed_payment_count INTEGER DEFAULT 0,
  last_failure_date TIMESTAMP WITH TIME ZONE,
  next_retry_date TIMESTAMP WITH TIME ZONE,
  retry_schedule JSONB DEFAULT '[]',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_dunning_states_subscription_id ON dunning_states(subscription_id);
CREATE INDEX IF NOT EXISTS idx_dunning_states_user_id ON dunning_states(user_id);
CREATE INDEX IF NOT EXISTS idx_dunning_states_status ON dunning_states(status);
CREATE INDEX IF NOT EXISTS idx_dunning_states_next_retry_date ON dunning_states(next_retry_date) WHERE next_retry_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dunning_states_last_failure_date ON dunning_states(last_failure_date);

-- Add comments for documentation
COMMENT ON TABLE dunning_states IS 'Tracks dunning state for subscriptions with payment failures';
COMMENT ON COLUMN dunning_states.subscription_id IS 'Reference to the subscription in dunning';
COMMENT ON COLUMN dunning_states.user_id IS 'Reference to the user who owns the subscription';
COMMENT ON COLUMN dunning_states.status IS 'Current dunning status: active, past_due, dunning_in_progress, dunning_expired, cancelled';
COMMENT ON COLUMN dunning_states.failed_payment_count IS 'Number of failed payment attempts';
COMMENT ON COLUMN dunning_states.next_retry_date IS 'When the next automatic retry will be attempted';
COMMENT ON COLUMN dunning_states.retry_schedule IS 'JSON array of retry attempts with scheduled dates and status';
COMMENT ON COLUMN dunning_states.metadata IS 'Additional information about the dunning process';

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_dunning_states_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_dunning_states_updated_at
  BEFORE UPDATE ON dunning_states
  FOR EACH ROW
  EXECUTE FUNCTION update_dunning_states_updated_at();

-- Create admin_audit_log table if it doesn't exist (for tracking admin actions)
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(50) NOT NULL,
  target_id UUID NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for admin_audit_log
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin_id ON admin_audit_log(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_action ON admin_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target ON admin_audit_log(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_at ON admin_audit_log(created_at);

-- Add comments for admin_audit_log
COMMENT ON TABLE admin_audit_log IS 'Audit log for admin actions on subscriptions and other resources';
COMMENT ON COLUMN admin_audit_log.admin_id IS 'The admin who performed the action';
COMMENT ON COLUMN admin_audit_log.action IS 'Type of action performed (e.g., manual_dunning_retry, cancel_subscription)';
COMMENT ON COLUMN admin_audit_log.target_type IS 'Type of resource affected (e.g., subscription, user)';
COMMENT ON COLUMN admin_audit_log.target_id IS 'ID of the affected resource';
COMMENT ON COLUMN admin_audit_log.metadata IS 'Additional context about the action';