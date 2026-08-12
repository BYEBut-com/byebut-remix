-- Create retention-related tables for churn management and email campaigns

-- Churn risk profiles table
CREATE TABLE IF NOT EXISTS churn_risk_profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  risk_level VARCHAR(20) NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  factors JSONB NOT NULL DEFAULT '{}',
  last_calculated TIMESTAMP WITH TIME ZONE NOT NULL,
  predicted_churn_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for churn_risk_profiles
CREATE INDEX IF NOT EXISTS idx_churn_risk_user_id ON churn_risk_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_churn_risk_level ON churn_risk_profiles(risk_level);
CREATE INDEX IF NOT EXISTS idx_churn_risk_score ON churn_risk_profiles(risk_score);
CREATE INDEX IF NOT EXISTS idx_churn_risk_last_calculated ON churn_risk_profiles(last_calculated);
CREATE INDEX IF NOT EXISTS idx_churn_risk_predicted_date ON churn_risk_profiles(predicted_churn_date) WHERE predicted_churn_date IS NOT NULL;

-- Add comments
COMMENT ON TABLE churn_risk_profiles IS 'Stores churn risk analysis for users to enable proactive retention campaigns';
COMMENT ON COLUMN churn_risk_profiles.risk_level IS 'Overall churn risk: low, medium, high, or critical';
COMMENT ON COLUMN churn_risk_profiles.risk_score IS 'Numerical risk score from 0-100';
COMMENT ON COLUMN churn_risk_profiles.factors IS 'JSON object containing individual risk factors (engagement_drop, payment_issues, etc.)';
COMMENT ON COLUMN churn_risk_profiles.predicted_churn_date IS 'Predicted date when user is likely to churn';

-- Retention campaign events table
CREATE TABLE IF NOT EXISTS retention_campaign_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sequence_id VARCHAR(100) NOT NULL,
  email_id VARCHAR(100) NOT NULL,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL,
  opened_at TIMESTAMP WITH TIME ZONE,
  clicked_at TIMESTAMP WITH TIME ZONE,
  converted_at TIMESTAMP WITH TIME ZONE,
  offer_used VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for retention_campaign_events
CREATE INDEX IF NOT EXISTS idx_retention_events_user_id ON retention_campaign_events(user_id);
CREATE INDEX IF NOT EXISTS idx_retention_events_sequence_id ON retention_campaign_events(sequence_id);
CREATE INDEX IF NOT EXISTS idx_retention_events_sent_at ON retention_campaign_events(sent_at);
CREATE INDEX IF NOT EXISTS idx_retention_events_user_sequence ON retention_campaign_events(user_id, sequence_id);

-- Add comments
COMMENT ON TABLE retention_campaign_events IS 'Tracks all retention email sends and user interactions';
COMMENT ON COLUMN retention_campaign_events.sequence_id IS 'ID of the retention sequence (e.g., trial_conversion, at_risk_retention)';
COMMENT ON COLUMN retention_campaign_events.email_id IS 'Identifier for the specific email in the sequence (e.g., day offset)';
COMMENT ON COLUMN retention_campaign_events.offer_used IS 'Promo code used if user converted';

-- Engagement logs table (for churn risk calculation)
CREATE TABLE IF NOT EXISTS engagement_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  device_count INTEGER NOT NULL DEFAULT 0,
  feature_usage JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for engagement_logs
CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_id ON engagement_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_engagement_logs_date ON engagement_logs(date);
CREATE INDEX IF NOT EXISTS idx_engagement_logs_user_date ON engagement_logs(user_id, date);

-- Add comments
COMMENT ON TABLE engagement_logs IS 'Daily engagement metrics for churn risk calculation and user analytics';
COMMENT ON COLUMN engagement_logs.minutes IS 'Total minutes of active usage for the day';
COMMENT ON COLUMN engagement_logs.device_count IS 'Number of devices active during the day';
COMMENT ON COLUMN engagement_logs.feature_usage IS 'JSON breakdown of feature usage for the day';

-- Support tickets table (for churn risk calculation)
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  sentiment VARCHAR(20) CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  category VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for support_tickets
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets(created_at);
CREATE INDEX IF NOT EXISTS idx_support_tickets_sentiment ON support_tickets(sentiment);

-- Add comments
COMMENT ON TABLE support_tickets IS 'Customer support tickets for churn risk analysis';
COMMENT ON COLUMN support_tickets.sentiment IS 'Sentiment analysis of the ticket (positive, neutral, negative)';

-- Create triggers for updated_at
CREATE OR REPLACE FUNCTION update_churn_risk_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_churn_risk_updated_at
  BEFORE UPDATE ON churn_risk_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_churn_risk_updated_at();

CREATE OR REPLACE FUNCTION update_engagement_logs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_engagement_logs_updated_at
  BEFORE UPDATE ON engagement_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_engagement_logs_updated_at();

CREATE OR REPLACE FUNCTION update_support_tickets_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_support_tickets_updated_at
  BEFORE UPDATE ON support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION update_support_tickets_updated_at();