-- WebSocket configuration per user
-- Allows dynamic configuration of WebSocket settings per user
-- Created: 2026-10-10
-- Purpose: Enable WebSocket config from database with fallback to env vars

CREATE TABLE IF NOT EXISTS websocket_config (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    max_connections INTEGER NOT NULL DEFAULT 10 CHECK (max_connections > 0),
    message_rate_limit INTEGER NOT NULL DEFAULT 100 CHECK (message_rate_limit > 0),
    enabled BOOLEAN NOT NULL DEFAULT true,
    ping_interval_secs BIGINT NOT NULL DEFAULT 30 CHECK (ping_interval_secs > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS: Users can only see/modify their own config
ALTER TABLE websocket_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own websocket config"
    ON websocket_config FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own websocket config"
    ON websocket_config FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own websocket config"
    ON websocket_config FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own websocket config"
    ON websocket_config FOR DELETE
    USING (auth.uid() = user_id);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_websocket_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER websocket_config_updated_at
    BEFORE UPDATE ON websocket_config
    FOR EACH ROW
    EXECUTE FUNCTION update_websocket_config_updated_at();

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_websocket_config_user_id ON websocket_config(user_id);

-- Comment
COMMENT ON TABLE websocket_config IS 'WebSocket configuration per user with fallback to environment variables';
