-- ============================================================================
-- MIGRATION: UX Feedback — ratings para apps generadas en Studio Gallery
-- ============================================================================
-- Purpose: Persistir feedback de UX de usuarios sobre apps generadas
--          para cálculo de avg_ux_rating y trending en la galería.
--
-- Used by: server/routes/studio-gallery-phase2.ts (POST /gallery/:id/feedback)
--          Materialized view avg_ux_rating (next migration)
-- ============================================================================

-- Tabla principal de feedback
CREATE TABLE IF NOT EXISTS ux_feedback (
  id BIGSERIAL PRIMARY KEY,
  app_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  category TEXT NOT NULL CHECK (category IN ('ux', 'design', 'performance', 'features', 'overall')),
  feedback_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(app_id, user_id) -- Un usuario puede ratear una app una sola vez
);

-- Índice para buscar feedback por app
CREATE INDEX IF NOT EXISTS idx_ux_feedback_app_id
  ON ux_feedback (app_id);

-- Índice para calcular avg por app
CREATE INDEX IF NOT EXISTS idx_ux_feedback_app_rating
  ON ux_feedback (app_id, rating);

-- Índice para feedback reciente
CREATE INDEX IF NOT EXISTS idx_ux_feedback_created_at
  ON ux_feedback (created_at DESC);

-- Comentario de tabla
COMMENT ON TABLE ux_feedback IS 'UX feedback ratings for Studio generated apps (1-5 scale)';

COMMENT ON COLUMN ux_feedback.rating IS 'Rating from 1 to 5 stars';
COMMENT ON COLUMN ux_feedback.category IS 'Feedback category: ux, design, performance, features, overall';
