-- Videos Table - Video Streaming & Scheduled Programming
-- Stores video metadata, content URLs, scheduling info, and status

CREATE TABLE IF NOT EXISTS videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Video metadata
  title TEXT NOT NULL,
  description TEXT,
  
  -- Storage & URLs
  storage_url TEXT NOT NULL,        -- Cloud URL or local path
  thumbnail_url TEXT,
  
  -- Technical specs
  duration_seconds INT,             -- Video duration in seconds
  bitrate_kbps INT,                 -- Bitrate in kilobits per second
  resolution TEXT,                  -- e.g., "1920x1080", "1280x720"
  file_size_bytes BIGINT,           -- File size in bytes
  
  -- Scheduling
  scheduled_at TIMESTAMP WITH TIME ZONE,  -- When to publish (NULL = publish now)
  
  -- Status tracking
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'published', 'failed', 'archived')),
  error_message TEXT,
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT valid_duration CHECK (duration_seconds IS NULL OR duration_seconds > 0),
  CONSTRAINT valid_bitrate CHECK (bitrate_kbps IS NULL OR bitrate_kbps > 0),
  CONSTRAINT valid_file_size CHECK (file_size_bytes IS NULL OR file_size_bytes > 0)
);

-- Indexes for common queries
CREATE INDEX idx_videos_user_id 
ON videos(user_id);

CREATE INDEX idx_videos_status 
ON videos(status);

CREATE INDEX idx_videos_created_at 
ON videos(created_at DESC);

CREATE INDEX idx_videos_scheduled_at 
ON videos(scheduled_at) 
WHERE scheduled_at IS NOT NULL AND status = 'scheduled';

CREATE INDEX idx_videos_user_status 
ON videos(user_id, status);

-- Enable RLS
ALTER TABLE videos ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see their own videos
DROP POLICY IF EXISTS "videos_user_isolation" 
ON videos;

CREATE POLICY "videos_user_isolation" 
ON videos 
FOR ALL 
USING (auth.uid() = user_id OR auth.jwt() ->> 'role' = 'service_role');

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_videos_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_videos_updated_at 
ON videos;

CREATE TRIGGER trigger_videos_updated_at
BEFORE UPDATE ON videos
FOR EACH ROW
EXECUTE FUNCTION update_videos_updated_at();

-- Function to auto-publish scheduled videos (can be called by cron)
CREATE OR REPLACE FUNCTION publish_scheduled_videos()
RETURNS TABLE(published_count INT) AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE videos 
  SET status = 'published', published_at = NOW()
  WHERE status = 'scheduled' 
    AND scheduled_at IS NOT NULL
    AND scheduled_at <= NOW();
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN QUERY SELECT v_count;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT ALL ON videos TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

-- Audit comment
COMMENT ON TABLE videos IS 'Stores video metadata, content URLs, and scheduling information for video streaming feature.';
