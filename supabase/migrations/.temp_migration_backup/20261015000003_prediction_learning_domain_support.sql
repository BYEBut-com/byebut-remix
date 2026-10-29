-- ============ PREDICTION LEARNING DOMAIN SUPPORT ============
-- Task: Add domain-based learning to Prediction Learning Engine
-- COHESIÓN: Enable per-domain accuracy metrics and learning
-- Date: 2026-10-15

-- Add domain column to prediction_execution_records
ALTER TABLE prediction_execution_records ADD COLUMN IF NOT EXISTS domain TEXT NOT NULL DEFAULT 'Technology';

-- Create index on domain for faster queries
CREATE INDEX IF NOT EXISTS idx_prediction_execution_records_domain ON prediction_execution_records(domain);

-- Create domain-specific accuracy metrics table
CREATE TABLE IF NOT EXISTS prediction_accuracy_metrics_by_domain (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL UNIQUE,
  prediction_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  cost_estimate_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  time_estimate_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  impact_estimate_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  confidence_calibration DECIMAL(5, 3) NOT NULL DEFAULT 0.0,
  total_predictions_made BIGINT NOT NULL DEFAULT 0,
  total_predictions_executed BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Index on domain for fast lookups
CREATE INDEX IF NOT EXISTS idx_prediction_accuracy_metrics_by_domain_domain ON prediction_accuracy_metrics_by_domain(domain);

-- Enable RLS
ALTER TABLE prediction_accuracy_metrics_by_domain ENABLE ROW LEVEL SECURITY;

-- Backend can manage all domain metrics
CREATE POLICY "Backend can manage domain metrics" ON prediction_accuracy_metrics_by_domain
  FOR ALL USING (TRUE);

-- Update get_all_execution_records to include domain
CREATE OR REPLACE FUNCTION get_all_execution_records(p_limit INTEGER DEFAULT 1000)
RETURNS TABLE (
  prediction_id UUID,
  predicted_impact DECIMAL,
  actual_impact DECIMAL,
  predicted_cost DECIMAL,
  actual_cost DECIMAL,
  predicted_time_hours DECIMAL,
  actual_time_hours DECIMAL,
  confidence_pct DECIMAL,
  was_successful BOOLEAN,
  executed_at TIMESTAMP WITH TIME ZONE,
  domain TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    prediction_id,
    predicted_impact,
    actual_impact,
    predicted_cost,
    actual_cost,
    predicted_time_hours,
    actual_time_hours,
    confidence_pct,
    was_successful,
    executed_at,
    domain
  FROM prediction_execution_records
  ORDER BY executed_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Update get_prediction_execution_record to include domain
CREATE OR REPLACE FUNCTION get_prediction_execution_record(p_prediction_id UUID)
RETURNS TABLE (
  predicted_impact DECIMAL,
  actual_impact DECIMAL,
  predicted_cost DECIMAL,
  actual_cost DECIMAL,
  predicted_time_hours DECIMAL,
  actual_time_hours DECIMAL,
  confidence_pct DECIMAL,
  was_successful BOOLEAN,
  executed_at TIMESTAMP WITH TIME ZONE,
  domain TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    predicted_impact,
    actual_impact,
    predicted_cost,
    actual_cost,
    predicted_time_hours,
    actual_time_hours,
    confidence_pct,
    was_successful,
    executed_at,
    domain
  FROM prediction_execution_records
  WHERE prediction_id = p_prediction_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get metrics for a specific domain
CREATE OR REPLACE FUNCTION get_domain_metrics(p_domain TEXT)
RETURNS TABLE (
  prediction_accuracy_pct DECIMAL,
  cost_estimate_accuracy_pct DECIMAL,
  time_estimate_accuracy_pct DECIMAL,
  impact_estimate_accuracy_pct DECIMAL,
  confidence_calibration DECIMAL,
  total_predictions_made BIGINT,
  total_predictions_executed BIGINT,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    prediction_accuracy_pct,
    cost_estimate_accuracy_pct,
    time_estimate_accuracy_pct,
    impact_estimate_accuracy_pct,
    confidence_calibration,
    total_predictions_made,
    total_predictions_executed,
    updated_at
  FROM prediction_accuracy_metrics_by_domain
  WHERE domain = p_domain
  ORDER BY updated_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Function to get all domain metrics
CREATE OR REPLACE FUNCTION get_all_domain_metrics()
RETURNS TABLE (
  domain TEXT,
  prediction_accuracy_pct DECIMAL,
  cost_estimate_accuracy_pct DECIMAL,
  time_estimate_accuracy_pct DECIMAL,
  impact_estimate_accuracy_pct DECIMAL,
  confidence_calibration DECIMAL,
  total_predictions_made BIGINT,
  total_predictions_executed BIGINT,
  updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    domain,
    prediction_accuracy_pct,
    cost_estimate_accuracy_pct,
    time_estimate_accuracy_pct,
    impact_estimate_accuracy_pct,
    confidence_calibration,
    total_predictions_made,
    total_predictions_executed,
    updated_at
  FROM prediction_accuracy_metrics_by_domain
  ORDER BY updated_at DESC;
END;
$$ LANGUAGE plpgsql;
