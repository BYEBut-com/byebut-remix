-- Training Feedback Loops Tables (Phase 1-2, 2026-11-06)
-- Continuous LLM Training System for 12 Rust Agents
--
-- Purpose: Track prediction feedback, cross-agent insights, unknown unknowns,
-- training passes, cross-validations, and coherence metrics for the training
-- orchestrator.
--
-- Tables:
-- 1. training_feedback — prediction_id → feedback → accuracy delta
-- 2. cross_agent_insights — source_agent → insight → applicable_to_agents
-- 3. unknown_unknowns — anomaly → investigation → sft_entry
-- 4. training_passes — agent → domain → accuracy metrics
-- 5. cross_validations — consensus_score → divergence analysis
-- 6. coherence_metrics — dataset health + alignment scores

-- ============================================================================
-- 1. TRAINING_FEEDBACK — Real-time prediction feedback
-- ============================================================================

CREATE TABLE IF NOT EXISTS training_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prediction_id TEXT NOT NULL,
  domain TEXT NOT NULL,  -- repo:code_quality, security:scanning, etc.
  predicted_value FLOAT8,
  actual_value FLOAT8,
  accuracy_delta FLOAT8,  -- actual - predicted
  abs_error_pct FLOAT8,   -- |predicted - actual| / |predicted| * 100
  confidence_pct FLOAT8,  -- 0-100
  was_successful BOOLEAN,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_training_feedback_prediction_id ON training_feedback(prediction_id);
CREATE INDEX idx_training_feedback_domain ON training_feedback(domain);
CREATE INDEX idx_training_feedback_created_at ON training_feedback(created_at DESC);

-- ============================================================================
-- 2. CROSS_AGENT_INSIGHTS — High-value insights broadcast to agents
-- ============================================================================

CREATE TABLE IF NOT EXISTS cross_agent_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_agent TEXT NOT NULL,
  content TEXT NOT NULL,
  confidence FLOAT8,  -- 0.0-1.0
  applicable_to_agents TEXT[] NOT NULL,  -- array of agent names
  domain TEXT,
  status TEXT DEFAULT 'broadcast',  -- broadcast, applied, archived
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  applied_at TIMESTAMP
);

CREATE INDEX idx_cross_agent_insights_source_agent ON cross_agent_insights(source_agent);
CREATE INDEX idx_cross_agent_insights_domain ON cross_agent_insights(domain);
CREATE INDEX idx_cross_agent_insights_created_at ON cross_agent_insights(created_at DESC);

-- ============================================================================
-- 3. UNKNOWN_UNKNOWNS — Anomalies detected and investigated
-- ============================================================================

CREATE TABLE IF NOT EXISTS unknown_unknowns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id UUID REFERENCES training_feedback(id) ON DELETE SET NULL,
  prediction_id TEXT,
  error_pct FLOAT8,  -- |predicted - actual| / |predicted| * 100
  actual_value FLOAT8,
  predicted_value FLOAT8,
  description TEXT,
  status TEXT DEFAULT 'detected',  -- detected, investigating, sft_created, resolved
  sft_entry JSONB,  -- SFT entry created from this anomaly
  root_cause TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  investigated_at TIMESTAMP
);

CREATE INDEX idx_unknown_unknowns_prediction_id ON unknown_unknowns(prediction_id);
CREATE INDEX idx_unknown_unknowns_status ON unknown_unknowns(status);
CREATE INDEX idx_unknown_unknowns_created_at ON unknown_unknowns(created_at DESC);

-- ============================================================================
-- 4. TRAINING_PASSES — Agent training session results
-- ============================================================================

CREATE TABLE IF NOT EXISTS training_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_id TEXT UNIQUE NOT NULL,
  agent_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  corpus_size INT,
  accuracy_avg FLOAT8,
  accuracy_std FLOAT8,
  accuracy_min FLOAT8,
  accuracy_max FLOAT8,
  unknown_unknowns_detected INT DEFAULT 0,
  new_training_examples INT DEFAULT 0,
  improvement_delta FLOAT8,  -- vs. previous pass
  duration_secs INT,
  difficulty_level TEXT,  -- BEGINNER, INTERMEDIATE, ADVANCED, EXPERT
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_training_passes_agent_name ON training_passes(agent_name);
CREATE INDEX idx_training_passes_domain ON training_passes(domain);
CREATE INDEX idx_training_passes_created_at ON training_passes(created_at DESC);

-- ============================================================================
-- 5. CROSS_VALIDATIONS — Consensus measurement (all 12 agents)
-- ============================================================================

CREATE TABLE IF NOT EXISTS cross_validations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  example_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  consensus_score FLOAT8,  -- 0.0-1.0
  agreement_count INT,  -- how many of 12 agents agreed
  divergence_detected BOOLEAN DEFAULT FALSE,
  divergence_analysis JSONB,  -- primary_groups, outliers, likely_causes
  agent_outputs JSONB,  -- [{agent_name, output}, ...]
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_cross_validations_example_id ON cross_validations(example_id);
CREATE INDEX idx_cross_validations_domain ON cross_validations(domain);
CREATE INDEX idx_cross_validations_consensus_score ON cross_validations(consensus_score DESC);
CREATE INDEX idx_cross_validations_created_at ON cross_validations(created_at DESC);

-- ============================================================================
-- 6. COHERENCE_METRICS — System health metrics (consolidated daily)
-- ============================================================================

CREATE TABLE IF NOT EXISTS coherence_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_coherence_score FLOAT8,  -- 0.0-1.0 consistency within domain
  cross_agent_alignment FLOAT8,  -- 0.0-1.0 agreement between 12 agents
  feedback_loop_latency_secs FLOAT8,  -- pred → feedback → metric → adjust
  unknown_unknowns_rate FLOAT8,  -- anomalies per week
  training_data_currency FLOAT8,  -- 0.0-1.0 freshness (decay 30 days)
  dataset_total_examples INT,
  agents_trained_today INT,
  avg_agent_accuracy FLOAT8,
  measured_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_coherence_metrics_measured_at ON coherence_metrics(measured_at DESC);

-- ============================================================================
-- 7. TRAINING_AUDIT_LOG — Complete audit trail for governance
-- ============================================================================

CREATE TABLE IF NOT EXISTS training_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id TEXT,  -- SFT entry being audited
  action TEXT NOT NULL,  -- created, validated, ingested, used, archived
  actor TEXT NOT NULL,  -- agent name or 'system'
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_training_audit_log_entry_id ON training_audit_log(entry_id);
CREATE INDEX idx_training_audit_log_action ON training_audit_log(action);
CREATE INDEX idx_training_audit_log_created_at ON training_audit_log(created_at DESC);

-- ============================================================================
-- RLS (Row-Level Security) — Open to service role initially
-- ============================================================================

-- Enable RLS on all new tables
ALTER TABLE training_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE cross_agent_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE unknown_unknowns ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cross_validations ENABLE ROW LEVEL SECURITY;
ALTER TABLE coherence_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_audit_log ENABLE ROW LEVEL SECURITY;

-- RLS policies: Allow authenticated users to read, service role can write
CREATE POLICY "Enable read access for authenticated users" ON training_feedback
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

CREATE POLICY "Enable read access for authenticated users" ON cross_agent_insights
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

CREATE POLICY "Enable read access for authenticated users" ON unknown_unknowns
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

CREATE POLICY "Enable read access for authenticated users" ON training_passes
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

CREATE POLICY "Enable read access for authenticated users" ON cross_validations
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

CREATE POLICY "Enable read access for authenticated users" ON coherence_metrics
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

CREATE POLICY "Enable read access for authenticated users" ON training_audit_log
  FOR SELECT USING (auth.role() = 'authenticated'::text OR auth.role() = 'service_role'::text);

-- Service role can insert/update
CREATE POLICY "Enable write for service role" ON training_feedback
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

CREATE POLICY "Enable write for service role" ON cross_agent_insights
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

CREATE POLICY "Enable write for service role" ON unknown_unknowns
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

CREATE POLICY "Enable write for service role" ON training_passes
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

CREATE POLICY "Enable write for service role" ON cross_validations
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

CREATE POLICY "Enable write for service role" ON coherence_metrics
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

CREATE POLICY "Enable write for service role" ON training_audit_log
  FOR INSERT WITH CHECK (auth.role() = 'service_role'::text);

-- ============================================================================
-- GRANT permissions
-- ============================================================================

GRANT SELECT, INSERT, UPDATE ON training_feedback TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON cross_agent_insights TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON unknown_unknowns TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON training_passes TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON cross_validations TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON coherence_metrics TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON training_audit_log TO authenticated, service_role;

-- ============================================================================
-- COMMENT FOR DOCUMENTATION
-- ============================================================================

COMMENT ON TABLE training_feedback IS 'Phase 1-2: Prediction feedback loops. Tracks predicted vs actual values to auto-tune thresholds. Feeds into PredictionFeedbackLoop and LearningEngine.';
COMMENT ON TABLE cross_agent_insights IS 'Phase 1-2: High-confidence insights (confidence >= 0.75) broadcast via Redis to applicable agents. Enables cross-agent learning without explicit coordination.';
COMMENT ON TABLE unknown_unknowns IS 'Phase 1-2: Anomalies with error > 30%. Investigated, converted to SFT entries, cross-validated by 12 agents. Auto-ingested if consensus >= 80%.';
COMMENT ON TABLE training_passes IS 'Phase 1-2: Training session results. Tracks accuracy, progression (BEGINNER→EXPERT), unknown unknowns detected, and improvement deltas.';
COMMENT ON TABLE cross_validations IS 'Phase 1-2: Consensus measurement. All 12 agents validate same example. Consensus >= 0.80 = auto-ingesta. < 0.65 = requires manual review.';
COMMENT ON TABLE coherence_metrics IS 'Phase 1-2: System health metrics. Consolidated daily. Used for dashboard and governance. Triggers alerts if metrics degrade.';
COMMENT ON TABLE training_audit_log IS 'Phase 1-2: Governance audit trail. Every SFT entry action is logged (created, validated, ingested, used, archived) with actor and details.';
