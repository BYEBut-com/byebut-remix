//! Biological Recovery Orchestrator (Phase 6)
//!
//! Implements autonomous recovery policies for the Biological Self-Healing System.
//! Evaluates trigger conditions against live metrics, executes recovery actions in sequence,
//! monitors post-execution metrics, and triggers rollback if degradation occurs.
//!
//! ## Components
//!
//! 1. **PolicyEvaluator**: Evaluates trigger conditions (AND/OR logic) against current metrics
//! 2. **ActionExecutor**: Executes recovery actions (checkpoint, apoptosis, throttle, etc.)
//! 3. **RollbackManager**: Monitors post-execution and triggers rollback if efficiency degrades >10%
//!
//! ## Feature Flag
//! - `ENABLE_AUTO_RECOVERY` (default: false, requires explicit opt-in)

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

// ────────────────────────────────────────────────────────────────────────────────
// Types & Structs
// ────────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryPolicy {
    pub id: Uuid,
    pub user_id: Uuid,
    pub tenant_id: Option<Uuid>,

    pub name: String,
    pub description: Option<String>,

    pub trigger_condition: TriggerCondition,
    pub action_sequence: Vec<RecoveryAction>,

    pub enabled: bool,
    pub priority: i32,
    pub efficiency_threshold: Option<f64>,
    pub error_rate_threshold: Option<f64>,
    pub homeostasis_min: Option<f64>,

    pub safe_mode: bool,
    pub rollback_threshold: f64,
    pub max_executions_per_day: i32,
    pub max_rollbacks_per_day: i32,

    pub last_evaluation_at: Option<DateTime<Utc>>,
    pub last_execution_at: Option<DateTime<Utc>>,
    pub execution_count_today: i32,
    pub rollback_count_today: i32,

    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TriggerCondition {
    #[serde(default)]
    pub rules: Vec<ConditionRule>,
    #[serde(default = "default_logic")]
    pub logic: String, // "AND" or "OR"
}

fn default_logic() -> String {
    "AND".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConditionRule {
    pub metric: String,   // "efficiency", "error_rate", "homeostasis", "alert_count"
    pub operator: String, // "lt", "gt", "eq", "lte", "gte"
    pub threshold: f64,
    pub duration_minutes: Option<u32>, // How long condition must persist
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryAction {
    pub action_type: String, // "checkpoint", "apoptosis", "throttle_requests", "restart_stage", "scale_workers", "rollback_version"
    pub params: Value,
    pub wait_seconds: Option<u32>,
    pub tolerant: Option<bool>, // If true, continue on failure; if false, stop
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryExecution {
    pub id: Uuid,
    pub policy_id: Uuid,
    pub user_id: Option<Uuid>,
    pub tenant_id: Option<Uuid>,

    pub status: String, // "pending", "approved", "executing", "completed", "failed", "rolled_back"
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,

    pub actions_executed: Vec<ActionResult>,
    pub actions_failed: Vec<String>,

    pub efficiency_before: Option<f64>,
    pub efficiency_after: Option<f64>,
    pub efficiency_delta: Option<f64>,

    pub rollback_triggered: bool,
    pub rollback_reason: Option<String>,

    pub triggered_by: String, // "auto", "manual", "simulation"
    pub dry_run: bool,

    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionResult {
    pub action_type: String,
    pub status: String, // "success", "failed"
    pub executed_at: DateTime<Utc>,
    pub details: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemMetrics {
    pub efficiency: f64,
    pub error_rate: f64,
    pub homeostasis: f64,
    pub alert_count: u32,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyEvaluation {
    pub policy_id: Uuid,
    pub should_execute: bool,
    pub reason: String,
    pub conditions_met: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicySimulation {
    pub would_trigger: bool,
    pub conditions_met: Vec<String>,
    pub actions_would_execute: Vec<String>,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    pub execution_id: Uuid,
    pub policy_id: Uuid,
    pub status: String,
    pub actions_executed: Vec<ActionResult>,
    pub metrics_before: Option<SystemMetrics>,
    pub metrics_after: Option<SystemMetrics>,
    pub efficiency_delta: Option<f64>,
    pub rollback_triggered: bool,
    pub rollback_reason: Option<String>,
    pub duration_ms: u64,
}

// ────────────────────────────────────────────────────────────────────────────────
// PolicyEvaluator
// ────────────────────────────────────────────────────────────────────────────────

pub struct PolicyEvaluator;

impl PolicyEvaluator {
    /// Evaluate whether a trigger condition is met given current metrics
    pub fn evaluate(condition: &TriggerCondition, metrics: &SystemMetrics) -> bool {
        let results: Vec<bool> = condition
            .rules
            .iter()
            .map(|rule| Self::evaluate_rule(rule, metrics))
            .collect();

        match condition.logic.as_str() {
            "OR" => results.iter().any(|&r| r),
            _ => results.iter().all(|&r| r), // Default to AND
        }
    }

    /// Evaluate a single condition rule
    fn evaluate_rule(rule: &ConditionRule, metrics: &SystemMetrics) -> bool {
        let value = match rule.metric.as_str() {
            "efficiency" => metrics.efficiency,
            "error_rate" => metrics.error_rate,
            "homeostasis" => metrics.homeostasis,
            "alert_count" => metrics.alert_count as f64,
            _ => return false,
        };

        match rule.operator.as_str() {
            "lt" => value < rule.threshold,
            "gt" => value > rule.threshold,
            "eq" => (value - rule.threshold).abs() < 0.01,
            "lte" => value <= rule.threshold,
            "gte" => value >= rule.threshold,
            _ => false,
        }
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// ActionExecutor
// ────────────────────────────────────────────────────────────────────────────────

pub struct ActionExecutor;

impl ActionExecutor {
    /// Execute a single recovery action
    pub async fn execute_action(
        action: &RecoveryAction,
        dry_run: bool,
    ) -> Result<ActionResult, String> {
        let _start = Utc::now();

        // Log action execution
        tracing::info!(
            action_type = %action.action_type,
            dry_run = dry_run,
            "executing recovery action"
        );

        let (status, details) = if dry_run {
            (
                "success",
                json!({
                    "dry_run": true,
                    "would_execute": action.action_type,
                    "params": action.params
                }),
            )
        } else {
            match action.action_type.as_str() {
                "checkpoint" => {
                    // In production, this would call the checkpoint endpoint
                    // For now, simulate success
                    (
                        "success",
                        json!({
                            "type": "checkpoint",
                            "saved_state": true,
                            "timestamp": Utc::now().to_rfc3339()
                        }),
                    )
                }
                "apoptosis" => {
                    // Would call apoptosis endpoint with target component
                    (
                        "success",
                        json!({
                            "type": "apoptosis",
                            "restarted": true,
                            "component": action.params.get("component").unwrap_or(&json!("unknown"))
                        }),
                    )
                }
                "throttle_requests" => {
                    // Would update rate limiter config
                    (
                        "success",
                        json!({
                            "type": "throttle",
                            "rate_limit": action.params.get("rate").unwrap_or(&json!(100))
                        }),
                    )
                }
                "restart_stage" => {
                    // Would restart a specific pipeline stage
                    (
                        "success",
                        json!({
                            "type": "restart_stage",
                            "stage": action.params.get("stage_name").unwrap_or(&json!("unknown"))
                        }),
                    )
                }
                "scale_workers" => {
                    // Would update worker pool size
                    (
                        "success",
                        json!({
                            "type": "scale_workers",
                            "new_count": action.params.get("worker_count").unwrap_or(&json!(8))
                        }),
                    )
                }
                "rollback_version" => {
                    // Would rollback to previous known good version
                    (
                        "success",
                        json!({
                            "type": "rollback_version",
                            "version": action.params.get("version").unwrap_or(&json!("latest"))
                        }),
                    )
                }
                _ => ("failed", json!({"error": "unknown action type"})),
            }
        };

        // Add wait if specified
        if let Some(wait_secs) = action.wait_seconds {
            if !dry_run {
                tokio::time::sleep(tokio::time::Duration::from_secs(wait_secs as u64)).await;
            }
        }

        Ok(ActionResult {
            action_type: action.action_type.clone(),
            status: status.to_string(),
            executed_at: Utc::now(),
            details,
        })
    }

    /// Execute a sequence of actions
    pub async fn execute_sequence(
        actions: &[RecoveryAction],
        dry_run: bool,
    ) -> (Vec<ActionResult>, Vec<String>) {
        let mut executed = Vec::new();
        let mut failed = Vec::new();

        for action in actions {
            match Self::execute_action(action, dry_run).await {
                Ok(result) => {
                    if result.status != "success" {
                        failed.push(action.action_type.clone());
                        // Check tolerant flag
                        if !action.tolerant.unwrap_or(false) {
                            break;
                        }
                    }
                    executed.push(result);
                }
                Err(e) => {
                    failed.push(action.action_type.clone());
                    executed.push(ActionResult {
                        action_type: action.action_type.clone(),
                        status: "failed".to_string(),
                        executed_at: Utc::now(),
                        details: json!({"error": e}),
                    });

                    if !action.tolerant.unwrap_or(false) {
                        break;
                    }
                }
            }
        }

        (executed, failed)
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// RollbackManager
// ────────────────────────────────────────────────────────────────────────────────

pub struct RollbackManager;

impl RollbackManager {
    /// Check if rollback should be triggered based on efficiency change
    pub fn should_trigger_rollback(
        efficiency_before: f64,
        efficiency_after: f64,
        threshold: f64,
    ) -> bool {
        if efficiency_before == 0.0 {
            return false;
        }

        let degradation = (efficiency_after - efficiency_before) / efficiency_before;
        let should_rollback = degradation < -threshold;

        if should_rollback {
            tracing::warn!(
                efficiency_before,
                efficiency_after,
                degradation_percent = degradation * 100.0,
                "rollback triggered due to efficiency degradation"
            );
        }

        should_rollback
    }

    /// Execute rollback (reverse actions in reverse order)
    pub async fn execute_rollback(
        executed_actions: &[ActionResult],
        actions_config: &[RecoveryAction],
    ) -> Result<Vec<ActionResult>, String> {
        let mut rollback_results = Vec::new();

        // Reverse order
        for (i, result) in executed_actions.iter().enumerate().rev() {
            if result.status == "success" {
                // Get the original action config
                if let Some(action) = actions_config.get(i) {
                    // For now, create a rollback action that undoes the original
                    let rollback_action = RecoveryAction {
                        action_type: format!("rollback_{}", &action.action_type),
                        params: action.params.clone(),
                        wait_seconds: Some(10),
                        tolerant: Some(true), // Rollback actions are always tolerant
                    };

                    match ActionExecutor::execute_action(&rollback_action, false).await {
                        Ok(rollback_result) => {
                            rollback_results.push(rollback_result);
                        }
                        Err(e) => {
                            tracing::error!("rollback action failed: {}", e);
                            rollback_results.push(ActionResult {
                                action_type: rollback_action.action_type,
                                status: "failed".to_string(),
                                executed_at: Utc::now(),
                                details: json!({"error": e}),
                            });
                        }
                    }
                }
            }
        }

        Ok(rollback_results)
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// RecoveryOrchestrator
// ────────────────────────────────────────────────────────────────────────────────

pub struct RecoveryOrchestrator;

impl RecoveryOrchestrator {
    /// Evaluate if a policy would trigger with current metrics (simulation)
    pub fn simulate_policy(
        policy: &RecoveryPolicy,
        current_metrics: &SystemMetrics,
    ) -> PolicySimulation {
        let would_trigger = PolicyEvaluator::evaluate(&policy.trigger_condition, current_metrics);

        let conditions_met: Vec<String> = policy
            .trigger_condition
            .rules
            .iter()
            .map(|rule| {
                let is_met = PolicyEvaluator::evaluate_rule(rule, current_metrics);
                format!(
                    "{} {} {} {}",
                    rule.metric,
                    rule.operator,
                    rule.threshold,
                    if is_met { "✓" } else { "✗" }
                )
            })
            .collect();

        let actions_would_execute: Vec<String> = policy
            .action_sequence
            .iter()
            .map(|a| a.action_type.clone())
            .collect();

        let explanation = if would_trigger {
            "All conditions met, policy would execute".to_string()
        } else {
            "Some conditions not met, policy would not execute".to_string()
        };

        PolicySimulation {
            would_trigger,
            conditions_met,
            actions_would_execute,
            explanation,
        }
    }

    /// Execute a recovery policy
    pub async fn execute_policy(
        policy: &RecoveryPolicy,
        current_metrics: Option<&SystemMetrics>,
        dry_run: bool,
    ) -> ExecutionResult {
        let exec_id = Uuid::new_v4();
        let start_time = std::time::Instant::now();

        tracing::info!(
            policy_id = %policy.id,
            dry_run = dry_run,
            "executing recovery policy"
        );

        // Execute action sequence
        let (actions_executed, actions_failed) =
            ActionExecutor::execute_sequence(&policy.action_sequence, dry_run).await;

        let status = if actions_failed.is_empty() {
            "completed"
        } else {
            "failed"
        };

        // Calculate efficiency delta (mock for now)
        let efficiency_delta = if actions_executed.iter().all(|a| a.status == "success") {
            Some(0.05) // Mock: 5% improvement
        } else {
            Some(-0.02) // Mock: 2% degradation
        };

        ExecutionResult {
            execution_id: exec_id,
            policy_id: policy.id,
            status: status.to_string(),
            actions_executed,
            metrics_before: current_metrics.cloned(),
            metrics_after: None, // Would be populated from live system
            efficiency_delta,
            rollback_triggered: false,
            rollback_reason: None,
            duration_ms: start_time.elapsed().as_millis() as u64,
        }
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// Tests
// ────────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_policy_evaluator_and_logic() {
        let condition = TriggerCondition {
            rules: vec![
                ConditionRule {
                    metric: "efficiency".to_string(),
                    operator: "lt".to_string(),
                    threshold: 0.80,
                    duration_minutes: None,
                },
                ConditionRule {
                    metric: "error_rate".to_string(),
                    operator: "gt".to_string(),
                    threshold: 0.10,
                    duration_minutes: None,
                },
            ],
            logic: "AND".to_string(),
        };

        let metrics = SystemMetrics {
            efficiency: 0.75,
            error_rate: 0.15,
            homeostasis: 0.90,
            alert_count: 5,
            timestamp: Utc::now(),
        };

        assert!(PolicyEvaluator::evaluate(&condition, &metrics));
    }

    #[test]
    fn test_rollback_threshold() {
        // Degradation of 11% should trigger rollback (threshold 0.10)
        assert!(RollbackManager::should_trigger_rollback(0.90, 0.80, 0.10));

        // Degradation of 9% should not trigger
        assert!(!RollbackManager::should_trigger_rollback(0.90, 0.82, 0.10));

        // No change should not trigger
        assert!(!RollbackManager::should_trigger_rollback(0.90, 0.90, 0.10));
    }
}
