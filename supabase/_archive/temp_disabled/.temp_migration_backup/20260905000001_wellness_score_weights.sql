-- Migration: wellness_score_weights table for configurable wellness score calculation
-- Task: 24.1 Crear migración `wellness_score_weights`
-- Validates Requirements: 10.2

-- Create the wellness_score_weights table
-- This table stores the global weights used for calculating wellness scores
-- Constraint: sum of all weights must approximate 1.0 (within 0.001 tolerance)
CREATE TABLE IF NOT EXISTS wellness_score_weights (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  screen_time             NUMERIC(6,4) NOT NULL DEFAULT 0.35 CHECK (screen_time >= 0 AND screen_time <= 1),
  curfew                  NUMERIC(6,4) NOT NULL DEFAULT 0.30 CHECK (curfew >= 0 AND curfew <= 1),
  app_diversity           NUMERIC(6,4) NOT NULL DEFAULT 0.20 CHECK (app_diversity >= 0 AND app_diversity <= 1),
  co2_reduction           NUMERIC(6,4) NOT NULL DEFAULT 0.15 CHECK (co2_reduction >= 0 AND co2_reduction <= 1),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wellness_weights_sum_check CHECK (
    ABS((screen_time + curfew + app_diversity + co2_reduction) - 1.0) < 0.001
  )
);

-- Create index on updated_at for getting the latest weights
CREATE INDEX IF NOT EXISTS wellness_score_weights_updated_at_idx
  ON wellness_score_weights(updated_at DESC);

-- Enable Row Level Security (global config, no row-level filtering)
ALTER TABLE wellness_score_weights ENABLE ROW LEVEL SECURITY;

-- Policy: Only service_role can modify wellness weights
-- Regular authenticated users can read but not modify
CREATE POLICY wellness_weights_read ON wellness_score_weights
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY wellness_weights_modify_service_role ON wellness_score_weights
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Insert default weights
-- Default: 35% screen_time, 30% curfew, 20% app_diversity, 15% co2_reduction = 100%
INSERT INTO wellness_score_weights (screen_time, curfew, app_diversity, co2_reduction)
VALUES (0.35, 0.30, 0.20, 0.15)
ON CONFLICT DO NOTHING;

-- Add comments to table for documentation
COMMENT ON TABLE wellness_score_weights IS
  'Global configuration for wellness score calculation weights.
   Requirement 10.2: Stores configurable weights for screen_time, curfew, app_diversity, and co2_reduction.
   Constraint: weights must sum to approximately 1.0 (within 0.001 tolerance).
   Only service_role can modify; authenticated users can read for client-side calculations.';

COMMENT ON COLUMN wellness_score_weights.screen_time IS
  'Weight for screen time component (default: 0.35 = 35%).
   Higher value = screen time has more impact on the wellness score.
   Lower is better (fewer hours of screen time = higher score).';

COMMENT ON COLUMN wellness_score_weights.curfew IS
  'Weight for curfew adherence component (default: 0.30 = 30%).
   Measures compliance with configured sleep/rest curfews.';

COMMENT ON COLUMN wellness_score_weights.app_diversity IS
  'Weight for app diversity component (default: 0.20 = 20%).
   Measures how varied the application usage patterns are (reduces narrowly-focused app dependence).';

COMMENT ON COLUMN wellness_score_weights.co2_reduction IS
  'Weight for CO2 reduction component (default: 0.15 = 15%).
   Measures energy savings and environmental impact contribution.';

COMMENT ON COLUMN wellness_score_weights.updated_at IS
  'Timestamp of the last update. Used to determine whether cached weights are stale.
   When weights are modified, cache invalidation should trigger automatically.';
