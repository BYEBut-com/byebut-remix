-- ============ AUTO-LEARNING MIGRATION ============
-- Task #9: Create tables for error pattern detection and auto-learning system

CREATE TABLE IF NOT EXISTS error_patterns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_type TEXT NOT NULL CHECK (error_type IN (
    'physics_simulation_error',
    'molecular_analysis_error',
    'energy_conversion_error',
    'prediction_error',
    'market_resolution_error'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  affected_modules TEXT[] NOT NULL,
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  root_cause_hypothesis TEXT,
  suggested_fix TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'fixed', 'wontfix')),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  first_occurrence TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  last_occurrence TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  fixed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learning_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_pattern_id UUID NOT NULL REFERENCES error_patterns(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('code_suggestion', 'parameter_adjustment', 'algorithm_change')),
  content TEXT NOT NULL,
  confidence_score DECIMAL(3, 2) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
  validation_result TEXT CHECK (validation_result IN ('pending', 'validated', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learning_loops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_at TIMESTAMP WITH TIME ZONE NOT NULL,
  patterns_analyzed INTEGER NOT NULL DEFAULT 0,
  suggestions_generated INTEGER NOT NULL DEFAULT 0,
  fixes_applied INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- ============ INDEXES ============
CREATE INDEX idx_error_patterns_status ON error_patterns(status);
CREATE INDEX idx_error_patterns_error_type ON error_patterns(error_type);
CREATE INDEX idx_error_patterns_severity ON error_patterns(severity);
CREATE INDEX idx_error_patterns_created_by ON error_patterns(created_by);
CREATE INDEX idx_error_patterns_first_occurrence ON error_patterns(first_occurrence);
CREATE INDEX idx_learning_feedback_pattern_id ON learning_feedback(error_pattern_id);
CREATE INDEX idx_learning_feedback_confidence ON learning_feedback(confidence_score DESC);
CREATE INDEX idx_learning_loops_triggered_at ON learning_loops(triggered_at);

-- ============ RLS POLICIES ============
ALTER TABLE error_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_loops ENABLE ROW LEVEL SECURITY;

-- Users can view their own error patterns
CREATE POLICY "Users can view own error patterns" ON error_patterns
  FOR SELECT
  USING (auth.uid() = created_by);

-- Users can view feedback related to their patterns
CREATE POLICY "Users can view own feedback" ON learning_feedback
  FOR SELECT
  USING (
    error_pattern_id IN (
      SELECT id FROM error_patterns WHERE created_by = auth.uid()
    )
  );

-- Backend can insert/update error patterns
CREATE POLICY "Backend can manage patterns" ON error_patterns
  FOR INSERT WITH CHECK (TRUE);

CREATE POLICY "Backend can update patterns" ON error_patterns
  FOR UPDATE USING (TRUE);

-- Backend can insert feedback
CREATE POLICY "Backend can insert feedback" ON learning_feedback
  FOR INSERT WITH CHECK (TRUE);

CREATE POLICY "Backend can update feedback" ON learning_feedback
  FOR UPDATE USING (TRUE);

-- Backend can view all learning loops
CREATE POLICY "Backend can view loops" ON learning_loops
  FOR SELECT USING (TRUE);

-- ============ FUNCTIONS ============
-- Function to get error patterns with high occurrence count
CREATE OR REPLACE FUNCTION get_high_frequency_errors(p_threshold INTEGER DEFAULT 5)
RETURNS TABLE (
  id UUID,
  error_type TEXT,
  severity TEXT,
  occurrence_count INTEGER,
  affected_modules TEXT[],
  last_occurred TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ep.id,
    ep.error_type,
    ep.severity,
    ep.occurrence_count,
    ep.affected_modules,
    ep.last_occurrence
  FROM error_patterns ep
  WHERE ep.occurrence_count >= p_threshold
    AND ep.status IN ('open', 'investigating')
  ORDER BY ep.occurrence_count DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate auto-fix success rate
CREATE OR REPLACE FUNCTION get_auto_fix_success_rate()
RETURNS TABLE (
  successful_fixes INTEGER,
  total_suggestions INTEGER,
  success_rate DECIMAL
) AS $$
DECLARE
  v_successful INTEGER;
  v_total INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_successful 
  FROM learning_feedback 
  WHERE validation_result = 'validated';
  
  SELECT COUNT(*) INTO v_total 
  FROM learning_feedback;
  
  RETURN QUERY SELECT 
    v_successful,
    v_total,
    CASE WHEN v_total > 0 THEN (v_successful::DECIMAL / v_total::DECIMAL * 100) ELSE 0 END;
END;
$$ LANGUAGE plpgsql;

-- Function to get system learning metrics
CREATE OR REPLACE FUNCTION get_learning_metrics()
RETURNS TABLE (
  total_errors INTEGER,
  total_occurrences INTEGER,
  patterns_fixed INTEGER,
  learning_loops_completed INTEGER,
  avg_loop_duration_ms DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    (SELECT COUNT(*) FROM error_patterns)::INTEGER,
    (SELECT COALESCE(SUM(occurrence_count), 0) FROM error_patterns)::INTEGER,
    (SELECT COUNT(*) FROM error_patterns WHERE status = 'fixed')::INTEGER,
    (SELECT COUNT(*) FROM learning_loops WHERE status = 'completed')::INTEGER,
    (SELECT COALESCE(AVG(duration_ms), 0) FROM learning_loops WHERE status = 'completed')::DECIMAL;
END;
$$ LANGUAGE plpgsql;

-- ============ AUTO-UPDATE TRIGGER ============
CREATE OR REPLACE FUNCTION update_error_pattern_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_error_pattern_timestamp
BEFORE UPDATE ON error_patterns
FOR EACH ROW
EXECUTE FUNCTION update_error_pattern_timestamp();

CREATE TRIGGER trigger_update_learning_feedback_timestamp
BEFORE UPDATE ON learning_feedback
FOR EACH ROW
EXECUTE FUNCTION update_error_pattern_timestamp();
