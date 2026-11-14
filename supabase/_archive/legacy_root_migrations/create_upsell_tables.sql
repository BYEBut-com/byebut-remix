-- Create upsell interactions table for tracking user interactions with upsell campaigns
-- This table helps measure upsell effectiveness and prevent spam

CREATE TABLE IF NOT EXISTS upsell_interactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id VARCHAR(100) NOT NULL,
  action VARCHAR(50) NOT NULL CHECK (action IN ('shown', 'dismissed', 'clicked', 'converted', 'ignored')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_user_id ON upsell_interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_campaign_id ON upsell_interactions(campaign_id);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_action ON upsell_interactions(action);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_created_at ON upsell_interactions(created_at);
CREATE INDEX IF NOT EXISTS idx_upsell_interactions_user_campaign ON upsell_interactions(user_id, campaign_id);

-- Add comments for documentation
COMMENT ON TABLE upsell_interactions IS 'Tracks user interactions with upsell campaigns for analytics and frequency capping';
COMMENT ON COLUMN upsell_interactions.user_id IS 'The user who interacted with the upsell';
COMMENT ON COLUMN upsell_interactions.campaign_id IS 'ID of the upsell campaign';
COMMENT ON COLUMN upsell_interactions.action IS 'Type of interaction: shown, dismissed, clicked, converted, ignored';
COMMENT ON COLUMN upsell_interactions.metadata IS 'Additional context about the interaction (device, location, etc.)';

-- Create screen_time_logs table if it doesn't exist (for usage tracking)
CREATE TABLE IF NOT EXISTS screen_time_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id UUID REFERENCES devices(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  app_breakdown JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for screen_time_logs
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_id ON screen_time_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_device_id ON screen_time_logs(device_id);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_date ON screen_time_logs(date);
CREATE INDEX IF NOT EXISTS idx_screen_time_logs_user_date ON screen_time_logs(user_id, date);

-- Add comments for screen_time_logs
COMMENT ON TABLE screen_time_logs IS 'Daily screen time logs for usage tracking and upsell triggers';
COMMENT ON COLUMN screen_time_logs.minutes IS 'Total minutes of screen time for the day';
COMMENT ON COLUMN screen_time_logs.app_breakdown IS 'JSON breakdown of time by app/category';

-- Create feature_usage_logs table if it doesn't exist (for premium feature tracking)
CREATE TABLE IF NOT EXISTS feature_usage_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  feature_name VARCHAR(100) NOT NULL,
  is_premium BOOLEAN DEFAULT false,
  usage_count INTEGER DEFAULT 1,
  last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for feature_usage_logs
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_id ON feature_usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_feature_name ON feature_usage_logs(feature_name);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_is_premium ON feature_usage_logs(is_premium);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_feature ON feature_usage_logs(user_id, feature_name);

-- Add comments for feature_usage_logs
COMMENT ON TABLE feature_usage_logs IS 'Logs of feature usage for tracking premium feature adoption';
COMMENT ON COLUMN feature_usage_logs.feature_name IS 'Name of the feature used';
COMMENT ON COLUMN feature_usage_logs.is_premium IS 'Whether this is a premium feature';
COMMENT ON COLUMN feature_usage_logs.usage_count IS 'Number of times this feature has been used';

-- Create trigger for updated_at on screen_time_logs
CREATE OR REPLACE FUNCTION update_screen_time_logs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_screen_time_logs_updated_at
  BEFORE UPDATE ON screen_time_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_screen_time_logs_updated_at();