-- ============================================================================
-- MIGRATION: Avg UX Rating — materialized view y trigger para ratings
-- ============================================================================
-- Purpose: Calcular y mantener avg_ux_rating en generated_apps basado en
--          ux_feedback para trending en la galería.
--
-- Flow:
--   1. Agregar columna avg_ux_rating a generated_apps
--   2. Crear materialized view mv_app_ux_ratings (avg por app)
--   3. Crear trigger que actualiza avg_ux_rating al insertar/actualizar feedback
--   4. Crear función refresh_mv_app_ux_ratings para batch refresh
-- ============================================================================

-- 1. Agregar columna avg_ux_rating a generated_apps
ALTER TABLE generated_apps
  ADD COLUMN IF NOT EXISTS avg_ux_rating NUMERIC(3, 2) DEFAULT NULL;

-- 2. Materialized view para cálculo eficiente de promedios
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_app_ux_ratings AS
SELECT
  app_id,
  COUNT(*) AS feedback_count,
  ROUND(AVG(rating)::NUMERIC, 2) AS avg_rating,
  MIN(rating) AS min_rating,
  MAX(rating) AS max_rating,
  NOW() AS last_updated
FROM ux_feedback
GROUP BY app_id
WITH DATA;

-- Índice para búsqueda rápida en la materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_app_ux_ratings_app_id
  ON mv_app_ux_ratings (app_id);

-- 3. Función para actualizar avg_ux_rating en generated_apps
CREATE OR REPLACE FUNCTION update_app_ux_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE generated_apps
  SET avg_ux_rating = (
    SELECT ROUND(AVG(rating)::NUMERIC, 2)
    FROM ux_feedback
    WHERE app_id = NEW.app_id
  ),
  updated_at = NOW()
  WHERE id = NEW.app_id::TEXT; -- app_id es el ID de generated_apps
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger que dispara al insertar o actualizar feedback
DROP TRIGGER IF EXISTS trigger_ux_feedback_update_rating ON ux_feedback;
CREATE TRIGGER trigger_ux_feedback_update_rating
  AFTER INSERT OR UPDATE ON ux_feedback
  FOR EACH ROW
  EXECUTE FUNCTION update_app_ux_rating();

-- 4. Función para refresh manual de la materialized view
CREATE OR REPLACE FUNCTION refresh_mv_app_ux_ratings()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_app_ux_ratings;
END;
$$ LANGUAGE plpgsql;

-- Comentarios
COMMENT ON COLUMN generated_apps.avg_ux_rating IS 'Average UX rating (1-5) from ux_feedback, updated by trigger';
COMMENT ON MATERIALIZED VIEW mv_app_ux_ratings IS 'Pre-calculated UX ratings per app for trending queries';
COMMENT ON FUNCTION refresh_mv_app_ux_ratings() IS 'Refresh the UX ratings materialized view (call after bulk inserts)';
