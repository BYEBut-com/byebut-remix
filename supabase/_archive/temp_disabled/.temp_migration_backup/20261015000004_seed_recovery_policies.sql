-- Biological Phase 6: Predefined Recovery Policies (Seed Data)
-- Inserts 3 predefined recovery policies available to all users
-- tenant_id IS NULL = available globally; copied per-org during org setup
-- Created: 2026-10-15

-- Policy 1: Basic Recovery
INSERT INTO biological_recovery_policies (
    name,
    description,
    enabled,
    priority,
    trigger_condition,
    action_sequence,
    efficiency_threshold,
    error_rate_threshold,
    homeostasis_min,
    safe_mode
) VALUES (
    'Basic Recovery - Throttle on Moderate Degradation',
    'Automatically throttle requests when efficiency drops moderately and error rate rises. Suitable for most workloads.',
    true,
    30,
    '{
      "rules": [
        {"metric": "efficiency", "operator": "<", "threshold": 0.70, "duration_minutes": 5},
        {"metric": "error_rate", "operator": ">", "threshold": 0.05, "duration_minutes": 5}
      ],
      "logic": "AND"
    }',
    '[
      {
        "type": "throttle_requests",
        "params": {"factor": 0.5},
        "wait_seconds": 30,
        "tolerant": false
      }
    ]',
    0.70,
    0.05,
    0.60,
    true
) ON CONFLICT (id) DO NOTHING;

-- Policy 2: Advanced Recovery
INSERT INTO biological_recovery_policies (
    name,
    description,
    enabled,
    priority,
    trigger_condition,
    action_sequence,
    efficiency_threshold,
    error_rate_threshold,
    homeostasis_min,
    safe_mode
) VALUES (
    'Advanced Recovery - Restart & Scale',
    'Restart degraded stage and scale workers in response to severe degradation. For production systems with auto-scaler capability.',
    true,
    60,
    '{
      "rules": [
        {"metric": "efficiency", "operator": "<", "threshold": 0.50, "duration_minutes": 2}
      ],
      "logic": "OR",
      "alternate_conditions": [
        {
          "rules": [
            {"metric": "homeostasis", "operator": "<", "threshold": 0.40, "duration_minutes": 3}
          ],
          "logic": "AND"
        }
      ]
    }',
    '[
      {
        "type": "checkpoint",
        "wait_seconds": 30,
        "tolerant": true
      },
      {
        "type": "restart_stage",
        "params": {"stage": "mitochondrial"},
        "wait_seconds": 60,
        "tolerant": false
      },
      {
        "type": "scale_workers",
        "params": {"count": 2},
        "wait_seconds": 45,
        "tolerant": true
      }
    ]',
    0.50,
    0.10,
    0.40,
    true
) ON CONFLICT (id) DO NOTHING;

-- Policy 3: Aggressive Recovery (disabled by default)
INSERT INTO biological_recovery_policies (
    name,
    description,
    enabled,
    priority,
    trigger_condition,
    action_sequence,
    efficiency_threshold,
    error_rate_threshold,
    homeostasis_min,
    safe_mode
) VALUES (
    'Aggressive Recovery - Full Rollback',
    'Trigger complete version rollback when system enters critical state. Use only in emergency; requires extensive testing before deployment.',
    false,
    90,
    '{
      "rules": [
        {"metric": "efficiency", "operator": "<", "threshold": 0.30, "duration_minutes": 1},
        {"metric": "error_rate", "operator": ">", "threshold": 0.20, "duration_minutes": 1},
        {"metric": "homeostasis", "operator": "<", "threshold": 0.25, "duration_minutes": 2}
      ],
      "logic": "AND"
    }',
    '[
      {
        "type": "throttle_requests",
        "params": {"factor": 0.1},
        "wait_seconds": 15,
        "tolerant": false
      },
      {
        "type": "clear_cache",
        "params": {},
        "wait_seconds": 10,
        "tolerant": true
      },
      {
        "type": "rollback_version",
        "params": {"target": "last_stable"},
        "wait_seconds": 120,
        "tolerant": false
      }
    ]',
    0.30,
    0.20,
    0.25,
    true
) ON CONFLICT (id) DO NOTHING;

-- Seed data protection: prevent accidental mutation
-- In production, these should be updated via controlled admin-only procedures
-- Admins can duplicate and customize these policies as needed

COMMENT ON TABLE biological_recovery_policies IS 'User-defined or predefined auto-recovery policies. Predefined policies have NULL user_id and tenant_id.';
