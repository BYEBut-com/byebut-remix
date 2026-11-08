-- ============================================================================
-- MIGRATION: Marketing Core (2026-11-08)
-- ============================================================================
-- Purpose: Create marketing_campaigns, marketing_posts, and platform_metrics tables
--          to enable multi-platform content distribution and analytics.
--
-- Tables:
-- 1. marketing_campaigns — Campaign metadata + ContentBrief schema
-- 2. marketing_posts — Individual platform posts with metrics snapshots
-- 3. platform_metrics — Time-series engagement metrics per post/platform
--
-- Real-time subscriptions:
-- - platform_metrics (INSERT events)
-- - marketing_campaigns (UPDATE events on status change)
-- ============================================================================

-- ============================================================================
-- 1. MARKETING_CAMPAIGNS — Campaign management
-- ============================================================================

CREATE TABLE IF NOT EXISTS marketing_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  segment TEXT NOT NULL CHECK (segment IN (
    'families', 'enterprise', 'schools', 'government', 'healthcare',
    'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg'
  )),
  
  -- ContentBrief schema in JSONB
  -- Structure:
  -- {
  --   "title": "Campaign Title",
  --   "description": "Campaign description",
  --   "target_audience": "...",
  --   "tone": "professional|casual|humorous|...",
  --   "platforms": ["x", "linkedin", "instagram"],
  --   "posts": [
  --     { "platform": "x", "text": "...", "media": [...] },
  --     { "platform": "linkedin", "text": "...", "media": [...] }
  --   ]
  -- }
  brief_json JSONB NOT NULL,
  
  -- Campaign status
  status TEXT NOT NULL CHECK (status IN (
    'draft', 'scheduled', 'published', 'paused', 'archived'
  )) DEFAULT 'draft',
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_user_id 
  ON marketing_campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_segment 
  ON marketing_campaigns(segment);
CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_status 
  ON marketing_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_created_at 
  ON marketing_campaigns(created_at DESC);

COMMENT ON TABLE marketing_campaigns IS 
  'Multi-platform marketing campaigns. ContentBrief includes title, description, target audience, tone, platform list, and per-platform post content with media.';

-- ============================================================================
-- 2. MARKETING_POSTS — Individual platform posts
-- ============================================================================

CREATE TABLE IF NOT EXISTS marketing_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES marketing_campaigns(id) ON DELETE CASCADE,
  
  -- Platform enum
  platform TEXT NOT NULL CHECK (platform IN (
    'x', 'linkedin', 'instagram', 'tiktok', 'youtube', 'facebook',
    'discord', 'telegram', 'reddit', 'email'
  )),
  
  -- External platform post ID
  post_id TEXT,
  
  -- Direct URL to post (when published)
  url TEXT,
  
  -- Content snapshot at time of publication
  content_snapshot JSONB DEFAULT '{}'::JSONB,
  
  -- Publication status
  status TEXT NOT NULL CHECK (status IN (
    'queued', 'published', 'failed'
  )) DEFAULT 'queued',
  
  -- Metrics snapshot at time of insertion (can be stale)
  metrics_json JSONB DEFAULT '{
    "impressions": 0,
    "clicks": 0,
    "shares": 0,
    "engagement_rate": 0.0
  }'::JSONB,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_marketing_posts_campaign_id 
  ON marketing_posts(campaign_id);
CREATE INDEX IF NOT EXISTS idx_marketing_posts_platform 
  ON marketing_posts(platform);
CREATE INDEX IF NOT EXISTS idx_marketing_posts_status 
  ON marketing_posts(status);
CREATE INDEX IF NOT EXISTS idx_marketing_posts_post_id 
  ON marketing_posts(post_id) WHERE post_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_marketing_posts_published_at 
  ON marketing_posts(published_at DESC) WHERE published_at IS NOT NULL;

COMMENT ON TABLE marketing_posts IS 
  'Individual posts published to each platform. Includes external post_id, URL, content snapshot, and metrics at time of insert. Real-time updates via platform_metrics table.';

-- ============================================================================
-- 3. PLATFORM_METRICS — Time-series engagement metrics
-- ============================================================================

CREATE TABLE IF NOT EXISTS platform_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES marketing_posts(id) ON DELETE CASCADE,
  
  -- Platform (denormalized from marketing_posts.platform for quick queries)
  platform TEXT NOT NULL CHECK (platform IN (
    'x', 'linkedin', 'instagram', 'tiktok', 'youtube', 'facebook',
    'discord', 'telegram', 'reddit', 'email'
  )),
  
  -- Engagement metrics
  impressions INT NOT NULL DEFAULT 0,
  clicks INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  engagement_rate FLOAT8 NOT NULL DEFAULT 0.0,
  
  -- Timestamp for time-series queries
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes (critical for real-time dashboards)
CREATE INDEX IF NOT EXISTS idx_platform_metrics_post_id 
  ON platform_metrics(post_id);
CREATE INDEX IF NOT EXISTS idx_platform_metrics_platform 
  ON platform_metrics(platform);
CREATE INDEX IF NOT EXISTS idx_platform_metrics_timestamp 
  ON platform_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_platform_metrics_post_timestamp 
  ON platform_metrics(post_id, timestamp DESC);

COMMENT ON TABLE platform_metrics IS 
  'Time-series engagement metrics for each published post. One row per metric update. Real-time subscription enabled. Used for analytics dashboards.';

-- ============================================================================
-- 4. RLS (Row-Level Security) Policies
-- ============================================================================

ALTER TABLE marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_metrics ENABLE ROW LEVEL SECURITY;

-- marketing_campaigns RLS
CREATE POLICY "Users can view own campaigns"
  ON marketing_campaigns FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own campaigns"
  ON marketing_campaigns FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own campaigns"
  ON marketing_campaigns FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Service role full access to campaigns"
  ON marketing_campaigns FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- marketing_posts RLS (inherit via campaign_id)
CREATE POLICY "Users can view own campaign posts"
  ON marketing_posts FOR SELECT
  TO authenticated
  USING (
    campaign_id IN (
      SELECT id FROM marketing_campaigns WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert posts for own campaigns"
  ON marketing_posts FOR INSERT
  TO authenticated
  WITH CHECK (
    campaign_id IN (
      SELECT id FROM marketing_campaigns WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update posts for own campaigns"
  ON marketing_posts FOR UPDATE
  TO authenticated
  USING (
    campaign_id IN (
      SELECT id FROM marketing_campaigns WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    campaign_id IN (
      SELECT id FROM marketing_campaigns WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Service role full access to posts"
  ON marketing_posts FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- platform_metrics RLS (inherit via post_id → campaign_id)
CREATE POLICY "Users can view metrics for own posts"
  ON platform_metrics FOR SELECT
  TO authenticated
  USING (
    post_id IN (
      SELECT mp.id FROM marketing_posts mp
      JOIN marketing_campaigns mc ON mc.id = mp.campaign_id
      WHERE mc.user_id = auth.uid()
    )
  );

CREATE POLICY "Service role full access to metrics"
  ON platform_metrics FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- ============================================================================
-- 5. REAL-TIME SUBSCRIPTIONS (Enable broadcast)
-- ============================================================================

-- Enable real-time on marketing_campaigns (for status change events)
ALTER TABLE marketing_campaigns REPLICA IDENTITY FULL;

-- Enable real-time on platform_metrics (for live engagement tracking)
ALTER TABLE platform_metrics REPLICA IDENTITY FULL;

-- Note: Subscription syntax is client-side (supabase-js):
-- const subscription = supabase
--   .from('platform_metrics')
--   .on('INSERT', payload => { /* update dashboard */ })
--   .subscribe();

-- ============================================================================
-- 6. GRANTS
-- ============================================================================

REVOKE ALL ON public.marketing_campaigns FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.marketing_campaigns TO authenticated;
GRANT ALL ON public.marketing_campaigns TO service_role;

REVOKE ALL ON public.marketing_posts FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.marketing_posts TO authenticated;
GRANT ALL ON public.marketing_posts TO service_role;

REVOKE ALL ON public.platform_metrics FROM PUBLIC, anon;
GRANT SELECT ON public.platform_metrics TO authenticated;
GRANT ALL ON public.platform_metrics TO service_role;

-- ============================================================================
-- 7. DOCUMENTATION
-- ============================================================================

COMMENT ON COLUMN marketing_campaigns.brief_json IS
  'ContentBrief schema: { title, description, target_audience, tone, platforms[], posts[{platform, text, media[]}] }';

COMMENT ON COLUMN marketing_posts.content_snapshot IS
  'JSONB snapshot of post content at time of publication. Enables audit trail of what was sent.';

COMMENT ON COLUMN marketing_posts.metrics_json IS
  'Initial metrics snapshot at INSERT time. For live metrics, query platform_metrics table with real-time subscription.';

COMMENT ON COLUMN platform_metrics.platform IS
  'Denormalized from marketing_posts.platform for efficient time-series queries (metrics by platform).';
