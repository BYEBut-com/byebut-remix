-- Biological Phase 6: Recovery Policies and Executions
-- Implements auto-recovery policy engine with condition evaluation, action sequencing, and rollback
-- Purpose: Enable autonomous system healing with user-defined or predefined policies
-- Created: 2026-10-15

-- Biological Recovery Policies
CREATE TABLE IF NOT EXISTS biological_recovery_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    tenant_id UUID,
    
    name TEXT NOT NULL,
    description TEXT,
    
    -- Trigger Conditions (JSON structure for AND/OR logic)
    trigger_condition JSONB NOT NULL DEFAULT '{
      "rules": [
        {
          "metric": "efficiency",
          "operator": "<",
          "threshold": 0.80,
          "duration_minutes": 5
        }
      ],
      "logic": "AND"
    }',
    
    -- Action Sequence (execute in order, respecting tolerant flag)
    action_sequence JSONB NOT NULL DEFAULT '[
      {
        "type": "checkpoint",
        "wait_seconds": 30,
        "tolerant": false
      }
    ]',
    
    -- Thresholds and controls
    enabled BOOLEAN NOT NULL DEFAULT false,
    priority INTEGER NOT NULL CHECK (priority >= 1 AND priority <= 100) DEFAULT 50,
    efficiency_threshold NUMERIC(5, 2) CHECK (efficiency_threshold >= 0 AND efficiency_threshold <= 100),
    error_rate_threshold NUMERIC(5, 2) CHECK (error_rate_threshold >= 0 AND error_rate_threshold <= 100),
    homeostasis_min NUMERIC(5, 2) CHECK (homeostasis_min >= 0 AND homeostasis_min <= 100),
    
    -- Execution Control
    safe_mode BOOLEAN NOT NULL DEFAULT true,
    max_executions_per_day INTEGER DEFAULT 5,
    max_rollbacks_per_day INTEGER DEFAULT 3,
    
    -- Tracking
    last_evaluation_at TIMESTAMPTZ,
    last_execution_at TIMESTAMPTZ,
    execution_count_today INTEGER DEFAULT 0,
    rollback_count_today INTEGER DEFAULT 0,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for policy queries
CREATE INDEX IF NOT EXISTS idx_bp_user_id ON biological_recovery_policies(user_id);
CREATE INDEX IF NOT EXISTS idx_bp_enabled ON biological_recovery_policies(enabled) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS idx_bp_priority ON biological_recovery_policies(priority DESC);
CREATE INDEX IF NOT EXISTS idx_bp_tenant ON biological_recovery_policies(tenant_id) WHERE tenant_id IS NOT NULL;

-- RLS: Users manage own policies
ALTER TABLE biological_recovery_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own policies"
    ON biological_recovery_policies FOR SELECT
    USING (auth.uid()::uuid = user_id);

CREATE POLICY "Users can create own policies"
    ON biological_recovery_policies FOR INSERT
    WITH CHECK (auth.uid()::uuid = user_id);

CREATE POLICY "Users can update own policies"
    ON biological_recovery_policies FOR UPDATE
    USING (auth.uid()::uuid = user_id)
    WITH CHECK (auth.uid()::uuid = user_id);

CREATE POLICY "Users can delete own policies"
    ON biological_recovery_policies FOR DELETE
    USING (auth.uid()::uuid = user_id);

CREATE POLICY "Service role can query all enabled policies"
    ON biological_recovery_policies FOR SELECT
    USING (auth.jwt() ->> 'role' = 'service_role' OR enabled = true);

-- Biological Recovery Executions (audit trail)
CREATE TABLE IF NOT EXISTS biological_recovery_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_id UUID NOT NULL REFERENCES biological_recovery_policies(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    tenant_id UUID,
    
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'executing', 'completed', 'failed', 'rolled_back')) DEFAULT 'pending',
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    
    actions_executed JSONB DEFAULT '[]',
    actions_failed JSONB DEFAULT '[]',
    
    efficiency_before NUMERIC(5, 2),
    efficiency_after NUMERIC(5, 2),
    efficiency_delta NUMERIC(5, 2),
    
    rollback_triggered BOOLEAN DEFAULT false,
    rollback_reason TEXT,
    
    triggered_by TEXT CHECK (triggered_by IN ('auto', 'manual', 'simulation')) DEFAULT 'manual',
    dry_run BOOLEAN DEFAULT false,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for execution queries
CREATE INDEX IF NOT EXISTS idx_bre_policy_id ON biological_recovery_executions(policy_id);
CREATE INDEX IF NOT EXISTS idx_bre_user_id ON biological_recovery_executions(user_id);
CREATE INDEX IF NOT EXISTS idx_bre_status ON biological_recovery_executions(status);
CREATE INDEX IF NOT EXISTS idx_bre_tenant ON biological_recovery_executions(tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bre_timestamp ON biological_recovery_executions(created_at DESC);

-- RLS: Users view own executions, admins see all
ALTER TABLE biological_recovery_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own executions"
    ON biological_recovery_executions FOR SELECT
    USING (auth.uid()::uuid = user_id);

CREATE POLICY "Admins can view all executions"
    ON biological_recovery_executions FOR SELECT
    USING (auth.jwt() ->> 'role' = 'admin');

CREATE POLICY "Service role can insert and update executions"
    ON biological_recovery_executions FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

COMMENT ON TABLE biological_recovery_policies IS 'User-defined or predefined auto-recovery policies for biological system healing';
COMMENT ON COLUMN biological_recovery_policies.trigger_condition IS 'JSON: rules (metric, operator, threshold) and logic (AND/OR)';
COMMENT ON COLUMN biological_recovery_policies.action_sequence IS 'JSON array of actions to execute in sequence: type, wait_seconds, tolerant flag';
COMMENT ON COLUMN biological_recovery_policies.safe_mode IS 'If true, require manual approval before executing; if false, execute automatically';
COMMENT ON COLUMN biological_recovery_policies.max_executions_per_day IS 'Circuit breaker: max executions in 24h rolling window';
COMMENT ON COLUMN biological_recovery_policies.max_rollbacks_per_day IS 'Circuit breaker: max rollbacks in 24h rolling window';

COMMENT ON TABLE biological_recovery_executions IS 'Audit trail of all policy executions, including results and rollback decisions';
COMMENT ON COLUMN biological_recovery_executions.efficiency_delta IS 'Positive = improved; negative = degraded (triggers rollback if < -10%)';
COMMENT ON COLUMN biological_recovery_executions.triggered_by IS 'Source: auto (cron), manual (UI), simulation (dry-run)';
