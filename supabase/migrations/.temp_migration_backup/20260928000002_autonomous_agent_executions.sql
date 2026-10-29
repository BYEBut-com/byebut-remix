-- Autonomous Agent Execution History
-- 
-- Stores execution history for the autonomous agent 7-step workflow
-- Enables tracking, auditing, and learning from past executions
--
-- Applied by: ByeBut Autonomous Agent - Week 2 (2026-09-28)

CREATE TABLE IF NOT EXISTS autonomous_agent_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Execution metadata
    goal TEXT NOT NULL,
    template TEXT DEFAULT 'generic',  -- wellness | parental | co2 | generic
    acceptance_criteria JSONB NOT NULL,
    
    -- 7-Step workflow tracking
    step1_understand JSONB,          -- TaskContext output
    step2_plan JSONB,                -- ExecutionPlan output
    step3_execute JSONB,             -- ExecutionResult output
    step4_verify JSONB,              -- VerificationReport output
    step5_diagnose JSONB,            -- RiskSignal[] output
    step6_iterate JSONB,             -- Retry decision + new plan
    step7_report JSONB,              -- Final ExecutionReport
    
    -- Execution result
    final_status TEXT NOT NULL DEFAULT 'pending',
    error_message TEXT,
    retry_count INT DEFAULT 0 CHECK (retry_count >= 0 AND retry_count <= 3),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Duration tracking
    duration_seconds INT,
    
    -- Audit trail
    created_by UUID REFERENCES auth.users(id),
    
    CONSTRAINT valid_status CHECK (final_status IN ('pending', 'in_progress', 'success', 'failed', 'partial', 'cancelled')),
    CONSTRAINT valid_template CHECK (template IN ('wellness', 'parental', 'co2', 'generic'))
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_autonomous_executions_user_id 
ON autonomous_agent_executions(user_id);

CREATE INDEX IF NOT EXISTS idx_autonomous_executions_status 
ON autonomous_agent_executions(final_status);

CREATE INDEX IF NOT EXISTS idx_autonomous_executions_created_at 
ON autonomous_agent_executions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_autonomous_executions_user_status 
ON autonomous_agent_executions(user_id, final_status);

-- Enable RLS
ALTER TABLE autonomous_agent_executions ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see their own executions
DROP POLICY IF EXISTS "autonomous_executions_user_isolation" 
ON autonomous_agent_executions;

CREATE POLICY "autonomous_executions_user_isolation" 
ON autonomous_agent_executions 
FOR ALL 
USING (auth.uid() = user_id OR auth.jwt() ->> 'role' = 'service_role');

-- Function to update completed_at and duration_seconds
CREATE OR REPLACE FUNCTION update_autonomous_execution_completion()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.final_status IN ('success', 'failed', 'partial', 'cancelled') 
       AND OLD.final_status NOT IN ('success', 'failed', 'partial', 'cancelled') THEN
        NEW.completed_at := NOW();
        NEW.duration_seconds := EXTRACT(EPOCH FROM (NOW() - NEW.started_at))::INT;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_autonomous_execution_completion 
ON autonomous_agent_executions;

CREATE TRIGGER trigger_autonomous_execution_completion
AFTER UPDATE ON autonomous_agent_executions
FOR EACH ROW
EXECUTE FUNCTION update_autonomous_execution_completion();

-- Grant permissions
GRANT ALL ON autonomous_agent_executions TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

-- Audit comment
COMMENT ON TABLE autonomous_agent_executions IS 'Execution history for autonomous 7-step workflow: Understand → Plan → Execute → Verify → Diagnose → Iterate → Report. Enables tracking and machine learning.';
