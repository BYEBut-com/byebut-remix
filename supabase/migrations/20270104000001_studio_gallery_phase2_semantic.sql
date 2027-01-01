-- ============================================================================
-- MIGRATION: Studio Gallery Phase 2 — Semantic Search + UX Feedback + Previews
-- Created: 2027-01-04 00:00:01 UYT
-- Purpose: Add vector embeddings (pgvector), UX feedback ratings, preview URLs,
--          and materialized metrics for Gallery Extraordinary discovery.
-- ============================================================================

-- ============================================================================
-- 1. Enable pgvector extension (if not already enabled)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================================
-- 2. Extend generated_apps table with Fase 2 columns
-- ============================================================================

ALTER TABLE generated_apps
  ADD COLUMN IF NOT EXISTS search_embedding vector(384),
  ADD COLUMN IF NOT EXISTS preview_urls JSONB DEFAULT '{"landing": null, "dashboard": null}'::jsonb,
  ADD COLUMN IF NOT EXISTS ux_score NUMERIC(3,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS avg_ux_rating NUMERIC(2,1),
  ADD COLUMN IF NOT EXISTS tech_stack JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS deployment_ready BOOLEAN DEFAULT false;

-- ============================================================================
-- 3. Create ux_feedback table for post-deploy ratings
-- ============================================================================

CREATE TABLE IF NOT EXISTS ux_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID NOT NULL REFERENCES generated_apps(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  feedback_text TEXT,
  category TEXT CHECK (category IN ('ui', 'performance', 'features', 'deploy', 'other')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT unique_feedback_per_user_per_app UNIQUE (app_id, user_id)
);

-- ============================================================================
-- 4. Create indices for performance
-- ============================================================================

-- Vector index for semantic search (IVFFlat or HNSW depending on PG version)
CREATE INDEX IF NOT EXISTS idx_generated_apps_embedding 
  ON generated_apps 
  USING ivfflat (search_embedding vector_cosine_ops) 
  WITH (lists = 100);

-- Indices for ux_feedback queries
CREATE INDEX IF NOT EXISTS idx_ux_feedback_app_id 
  ON ux_feedback(app_id);

CREATE INDEX IF NOT EXISTS idx_ux_feedback_user_id 
  ON ux_feedback(user_id);

CREATE INDEX IF NOT EXISTS idx_ux_feedback_created_at 
  ON ux_feedback(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ux_feedback_app_created 
  ON ux_feedback(app_id, created_at DESC);

-- Index for filtering by tech stack
CREATE INDEX IF NOT EXISTS idx_generated_apps_tech_stack 
  ON generated_apps 
  USING GIN (tech_stack);

-- Index for deployment_ready filter
CREATE INDEX IF NOT EXISTS idx_generated_apps_deployment_ready 
  ON generated_apps(deployment_ready) 
  WHERE is_public = true;

-- ============================================================================
-- 5. Enable RLS on ux_feedback table
-- ============================================================================

ALTER TABLE ux_feedback ENABLE ROW LEVEL SECURITY;

-- Policy: SELECT — anyone can see feedback for public apps, but only own feedback for private
CREATE POLICY ux_feedback_select_public_or_own 
  ON ux_feedback 
  FOR SELECT 
  USING (
    EXISTS (SELECT 1 FROM generated_apps WHERE id = app_id AND is_public = true)
    OR auth.uid() = user_id
  );

-- Policy: INSERT — authenticated users can rate public apps
CREATE POLICY ux_feedback_insert_public_apps 
  ON ux_feedback 
  FOR INSERT 
  WITH CHECK (
    auth.uid() = user_id 
    AND EXISTS (SELECT 1 FROM generated_apps WHERE id = app_id AND is_public = true)
  );

-- Policy: UPDATE — users can only update their own feedback
CREATE POLICY ux_feedback_update_own 
  ON ux_feedback 
  FOR UPDATE 
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: DELETE — users can only delete their own feedback
CREATE POLICY ux_feedback_delete_own 
  ON ux_feedback 
  FOR DELETE 
  USING (auth.uid() = user_id);

-- ============================================================================
-- 6. Trigger to update avg_ux_rating in generated_apps
-- ============================================================================

CREATE OR REPLACE FUNCTION update_app_avg_ux_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE generated_apps
  SET avg_ux_rating = (
    SELECT ROUND(AVG(rating)::numeric, 1)
    FROM ux_feedback
    WHERE app_id = CASE 
      WHEN TG_OP = 'DELETE' THEN OLD.app_id 
      ELSE NEW.app_id 
    END
  )
  WHERE id = CASE 
    WHEN TG_OP = 'DELETE' THEN OLD.app_id 
    ELSE NEW.app_id 
  END;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_app_avg_ux_rating_insert
  AFTER INSERT ON ux_feedback
  FOR EACH ROW
  EXECUTE FUNCTION update_app_avg_ux_rating();

CREATE TRIGGER trigger_update_app_avg_ux_rating_update
  AFTER UPDATE ON ux_feedback
  FOR EACH ROW
  EXECUTE FUNCTION update_app_avg_ux_rating();

CREATE TRIGGER trigger_update_app_avg_ux_rating_delete
  AFTER DELETE ON ux_feedback
  FOR EACH ROW
  EXECUTE FUNCTION update_app_avg_ux_rating();

-- ============================================================================
-- 7. Trigger to update generated_apps.updated_at on embedding/preview insert
-- ============================================================================

CREATE OR REPLACE FUNCTION update_generated_apps_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_generated_apps_timestamp
  BEFORE UPDATE ON generated_apps
  FOR EACH ROW
  EXECUTE FUNCTION update_generated_apps_timestamp();

-- ============================================================================
-- 8. Comments for documentation
-- ============================================================================

COMMENT ON COLUMN generated_apps.search_embedding IS 'Vector embedding (384-dim) from nomic-embed-text of name + description + domain + capabilities';
COMMENT ON COLUMN generated_apps.preview_urls IS 'JSON object: {landing: "url/to/landing.png", dashboard: "url/to/dashboard.png"}';
COMMENT ON COLUMN generated_apps.ux_score IS 'Composite UX score (0-1) derived from avg_ux_rating + code quality heuristic';
COMMENT ON COLUMN generated_apps.avg_ux_rating IS 'Average rating from ux_feedback (1-5), materialized from trigger';
COMMENT ON COLUMN generated_apps.tech_stack IS 'JSON: {next_version, node_version, react_version, features_count, components_count}';
COMMENT ON COLUMN generated_apps.deployment_ready IS 'true if Dockerfile + .env.example + vercel.json present in generated ZIP';
COMMENT ON TABLE ux_feedback IS 'Post-deploy UX feedback from users rating public generated apps';

-- ============================================================================
-- 9. Create search helper function (for convenience in backend)
-- ============================================================================

CREATE OR REPLACE FUNCTION search_apps_semantic(
  query_embedding vector(384),
  limit_count INT DEFAULT 10,
  domain_filter TEXT DEFAULT NULL,
  min_rating NUMERIC DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  app_name TEXT,
  description TEXT,
  domain TEXT,
  is_public BOOLEAN,
  avg_ux_rating NUMERIC,
  similarity NUMERIC,
  preview_urls JSONB,
  tech_stack JSONB,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ga.id,
    ga.app_name,
    ga.gallery_description,
    ga.domain,
    ga.is_public,
    ga.avg_ux_rating,
    (1 - (ga.search_embedding <=> query_embedding))::NUMERIC AS similarity,
    ga.preview_urls,
    ga.tech_stack,
    ga.created_at
  FROM generated_apps ga
  WHERE ga.is_public = true
    AND (domain_filter IS NULL OR ga.domain = domain_filter)
    AND (min_rating IS NULL OR ga.avg_ux_rating >= min_rating)
    AND ga.search_embedding IS NOT NULL
  ORDER BY similarity DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 10. Create materialized view for gallery dashboard (top rated, trending)
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS gallery_trending AS
SELECT 
  ga.id,
  ga.app_name,
  ga.gallery_description,
  ga.domain,
  ga.is_public,
  ga.published_at,
  ga.avg_ux_rating,
  ga.ux_score,
  ga.preview_urls,
  COUNT(uf.id)::INT AS total_feedback_count,
  ga.created_at,
  ga.updated_at
FROM generated_apps ga
LEFT JOIN ux_feedback uf ON ga.id = uf.app_id
WHERE ga.is_public = true
GROUP BY ga.id, ga.app_name, ga.gallery_description, ga.domain, 
         ga.is_public, ga.published_at, ga.avg_ux_rating, ga.ux_score, 
         ga.preview_urls, ga.created_at, ga.updated_at
ORDER BY ga.avg_ux_rating DESC NULLS LAST, ga.published_at DESC;

CREATE UNIQUE INDEX IF NOT EXISTS idx_gallery_trending_id 
  ON gallery_trending(id);

-- ============================================================================
-- 11. Grant permissions for RLS policies
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON ux_feedback TO authenticated;
GRANT SELECT ON gallery_trending TO authenticated;
GRANT EXECUTE ON FUNCTION search_apps_semantic TO authenticated;
