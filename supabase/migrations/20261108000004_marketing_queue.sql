-- ============================================================================
-- MIGRATION: Marketing Queue (2026-11-08)
-- ============================================================================
-- Purpose: Create marketing_queue table for enqueueing posts to platform queues
--          before publication. Separates creation from publishing for better UX.
--
-- Table:
-- 1. marketing_queue — Queue items pending publication across platforms
--
-- ============================================================================

-- ============================================================================
-- 1. MARKETING_QUEUE — Queue for pending posts
-- ============================================================================

CREATE TABLE IF NOT EXISTS marketing_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Platform this post is queued for
  platform TEXT NOT NULL CHECK (platform IN (
    'x', 'linkedin', 'instagram', 'tiktok', 'youtube', 'facebook',
    'discord', 'telegram', 'reddit', 'email'
  )),
  
  -- Queue status
  status TEXT NOT NULL CHECK (status IN (
    'pending', 'processing', 'published', 'failed', 'dead_letter'
  )) DEFAULT 'pending',
  
  -- Content snapshot from campaign brief
  brief_json JSONB NOT NULL,
  
  -- Error message if failed
  error_message TEXT,
  
  -- Retry logic
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  
  -- Scheduling
  scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_marketing_queue_user_id 
  ON marketing_queue(user_id);
CREATE INDEX IF NOT EXISTS idx_marketing_queue_campaign_id 
  ON marketing_queue(campaign_id);
CREATE INDEX IF NOT EXISTS idx_marketing_queue_platform 
  ON marketing_queue(platform);
CREATE INDEX IF NOT EXISTS idx_marketing_queue_status 
  ON marketing_queue(status);
CREATE INDEX IF NOT EXISTS idx_marketing_queue_created_at 
  ON marketing_queue(created_at DESC);

COMMENT ON TABLE marketing_queue IS 
  'Queue of pending posts to be published to each platform. Populated by POST /api/v1/marketing/campaigns/:id/publish endpoint.';

-- ============================================================================
-- 2. RLS (Row-Level Security) Policies
-- ============================================================================

ALTER TABLE marketing_queue ENABLE ROW LEVEL SECURITY;

-- marketing_queue RLS
CREATE POLICY "Users can view own queue items"
  ON marketing_queue FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own queue items"
  ON marketing_queue FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own queue items"
  ON marketing_queue FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to queue"
  ON marketing_queue FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- ============================================================================
-- 3. GRANTS
-- ============================================================================

REVOKE ALL ON public.marketing_queue FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.marketing_queue TO authenticated;
GRANT ALL ON public.marketing_queue TO service_role;

-- ============================================================================
-- 4. REAL-TIME SUBSCRIPTIONS
-- ============================================================================

ALTER TABLE marketing_queue REPLICA IDENTITY FULL;

