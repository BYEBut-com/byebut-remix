-- ============ PREDICTION LEARNING PERSISTENCE ============
-- Task: Enable persistence for Prediction Learning Engine and 5 Loops of Continuous Learning
-- COHESIÓN: Store learned thresholds and execution history in Supabase for persistence across restarts

-- Table for storing prediction execution records
CREATE TABLE IF NOT EXISTS prediction_execution_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prediction_id UUID NOT NULL UNIQUE,
  predicted_impact DECIMAL(10, 2) NOT NULL,
  actual_impact DECIMAL(10, 2) NOT NULL,
  predicted_cost DECIMAL(10, 2) NOT NULL,
  actual_cost DECIMAL(10, 2) NOT NULL,
  predicted_time_hours DECIMAL(10, 2) NOT NULL,
  actual_time_hours DECIMAL(10, 2) NOT NULL,
  confidence_pct DECIMAL(5, 2) NOT NULL CHECK (confidence_pct >= 0 AND confidence_pct <= 100),
  was_successful BOOLEAN NOT NULL,
  executed_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Table for storing learned thresholds for auto-tuning
CREATE TABLE IF NOT EXISTS prediction_learned_thresholds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  confidence_adjustment_factor DECIMAL(5, 3) NOT NULL DEFAULT 1.0,
  impact_weight_adjustment DECIMAL(5, 3) NOT NULL DEFAULT 1.0,
  risk_weight_adjustment DECIMAL(5, 3) NOT NULL DEFAULT 1.0,
  effort_weight_adjustment DECIMAL(5, 3) NOT NULL DEFAULT 1.0,
  last_updated TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Table for storing accuracy metrics
CREATE TABLE IF NOT EXISTS prediction_accuracy_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prediction_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  cost_estimate_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  time_estimate_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  impact_estimate_accuracy_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.0,
  confidence_calibration DECIMAL(5, 3) NOT NULL DEFAULT 0.0,
  total_predictions_made BIGINT NOT NULL DEFAULT 0,
  total_predictions_executed BIGINT NOT NULL DEFAULT 0,
  last_updated TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ============ INDEXES ============
CREATE INDEX IF NOT EXISTS idx_prediction_execution_records_prediction_id ON prediction_execution_records(prediction_id);
CREATE INDEX IF NOT EXISTS idx_prediction_execution_records_executed_at ON prediction_execution_records(executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_prediction_learned_thresholds_last_updated ON prediction_learned_thresholds(last_updated DESC);
CREATE INDEX IF NOT EXISTS idx_prediction_accuracy_metrics_last_updated ON prediction_accuracy_metrics(last_updated DESC);

-- ============ RLS POLICIES ============
ALTER TABLE prediction_execution_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE prediction_learned_thresholds ENABLE ROW LEVEL SECURITY;
ALTER TABLE prediction_accuracy_metrics ENABLE ROW LEVEL SECURITY;

-- Backend can manage all prediction data (internal system use)
CREATE POLICY "Backend can manage execution records" ON prediction_execution_records
  FOR ALL USING (TRUE);

CREATE POLICY "Backend can manage learned thresholds" ON prediction_learned_thresholds
  FOR ALL USING (TRUE);

CREATE POLICY "Backend can manage accuracy metrics" ON prediction_accuracy_metrics
  FOR ALL USING (TRUE);

-- ============ FUNCTIONS ============
-- Function to upsert learned thresholds (single row table)
CREATE OR REPLACE FUNCTION upsert_learned_thresholds(
  p_confidence_adj DECIMAL,
  p_impact_adj DECIMAL,
  p_risk_adj DECIMAL,
  p_effort_adj DECIMAL
)
RETURNS UUID AS $$
DECLARE
  v_id UUID;
BEGIN
  -- Delete existing row (single row table pattern)
  DELETE FROM prediction_learned_thresholds;
  
  -- Insert new row
  INSERT INTO prediction_learned_thresholds (
    confidence_adjustment_factor,
    impact_weight_adjustment,
    risk_weight_adjustment,
    effort_weight_adjustment,
    last_updated
  ) VALUES (
    p_confidence_adj,
    p_impact_adj,
    p_risk_adj,
    p_effort_adj,
    NOW()
  )
  RETURNING id INTO v_id;
  
  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

-- Function to upsert accuracy metrics (single row table)
CREATE OR REPLACE FUNCTION upsert_accuracy_metrics(
  p_prediction_acc DECIMAL,
  p_cost_acc DECIMAL,
  p_time_acc DECIMAL,
  p_impact_acc DECIMAL,
  p_confidence_cal DECIMAL,
  p_total_made BIGINT,
  p_total_executed BIGINT
)
RETURNS UUID AS $$
DECLARE
  v_id UUID;
BEGIN
  -- Delete existing row (single row table pattern)
  DELETE FROM prediction_accuracy_metrics;
  
  -- Insert new row
  INSERT INTO prediction_accuracy_metrics (
    prediction_accuracy_pct,
    cost_estimate_accuracy_pct,
    time_estimate_accuracy_pct,
    impact_estimate_accuracy_pct,
    confidence_calibration,
    total_predictions_made,
    total_predictions_executed,
    last_updated
  ) VALUES (
    p_prediction_acc,
    p_cost_acc,
    p_time_acc,
    p_impact_acc,
    p_confidence_cal,
    p_total_made,
    p_total_executed,
    NOW()
  )
  RETURNING id INTO v_id;
  
  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get latest learned thresholds
CREATE OR REPLACE FUNCTION get_latest_learned_thresholds()
RETURNS TABLE (
  confidence_adjustment_factor DECIMAL,
  impact_weight_adjustment DECIMAL,
  risk_weight_adjustment DECIMAL,
  effort_weight_adjustment DECIMAL,
  last_updated TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    confidence_adjustment_factor,
    impact_weight_adjustment,
    risk_weight_adjustment,
    effort_weight_adjustment,
    last_updated
  FROM prediction_learned_thresholds
  ORDER BY last_updated DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Function to get latest accuracy metrics
CREATE OR REPLACE FUNCTION get_latest_accuracy_metrics()
RETURNS TABLE (
  prediction_accuracy_pct DECIMAL,
  cost_estimate_accuracy_pct DECIMAL,
  time_estimate_accuracy_pct DECIMAL,
  impact_estimate_accuracy_pct DECIMAL,
  confidence_calibration DECIMAL,
  total_predictions_made BIGINT,
  total_predictions_executed BIGINT,
  last_updated TIMESTAMP WITH TIME ZONE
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
    last_updated
  FROM prediction_accuracy_metrics
  ORDER BY last_updated DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Function to get execution history for a prediction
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
  executed_at TIMESTAMP WITH TIME ZONE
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
    executed_at
  FROM prediction_execution_records
  WHERE prediction_id = p_prediction_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get all execution records (limit for performance)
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
  executed_at TIMESTAMP WITH TIME ZONE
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
    executed_at
  FROM prediction_execution_records
  ORDER BY executed_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;
