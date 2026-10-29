-- Expandir segmentos de 3 a 12+ verticales
-- COHESIÓN: Mantener coherencia entre schema, types, y docs
-- Disgregación: Permitir expansión modular sin romper datos existentes

-- Actualizar CHECK constraint en landing_sessions
ALTER TABLE landing_sessions
DROP CONSTRAINT IF EXISTS landing_sessions_predicted_segment_check;

ALTER TABLE landing_sessions
ADD CONSTRAINT landing_sessions_predicted_segment_check
CHECK (predicted_segment IN ('families', 'enterprise', 'schools', 'government', 'healthcare', 'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg', 'unknown'));

-- Actualizar CHECK constraint en user_segmentation
ALTER TABLE user_segmentation
DROP CONSTRAINT IF EXISTS user_segmentation_predicted_segment_check;

ALTER TABLE user_segmentation
ADD CONSTRAINT user_segmentation_predicted_segment_check
CHECK (predicted_segment IN ('families', 'enterprise', 'schools', 'government', 'healthcare', 'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg', 'unknown'));

-- Comentario para clarificar propósito
COMMENT ON COLUMN landing_sessions.predicted_segment IS 'Segmento predicho por Landing Intelligence (12+ verticales)';
COMMENT ON COLUMN user_segmentation.predicted_segment IS 'Segmento asignado al usuario (12+ verticales)';
