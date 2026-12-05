//! Motor de Recovery Policies para el Meta-Orchestrator (Task 5.4 enrichment).
//!
//! Port canónico del motor que vivía duplicado en
//! `rust-sidecar/src/modules/meta_orchestrator.rs` (líneas ~1362-1700), más
//! `collect_system_metrics()` — la pieza que faltaba para que
//! `start_recovery`/`check_recovery` dejen de ser stubs.
//!
//! ## Sistema de métricas
//!
//! `SystemMetrics` se resuelve en este orden (el primero que funcione gana,
//! y `source` declara cuál se usó — nada de fuentes silenciosas):
//!
//! 1. `payload.metrics` explícito del caller.
//! 2. `BYEBUT_MITO_HEALTH_URL` (o `{RUST_SIDECAR_URL|SIDECAR_URL}/api/biological/mitochondrial/health`,
//!    default `http://127.0.0.1:8080`) — superficie mitocondrial del monolito.
//! 3. Battery local (`crate::learning::battery`): legitimacy + quality reports
//!    del dataset canónico — datos reales en disco, siempre disponibles.
//!
//! Mapping battery → SystemMetrics:
//! - `efficiency`     = legit_ratio (fracción de records que pasan legitimacy_check)
//! - `error_rate`     = 1 - legit_ratio (fracción rechazada = ruido/error)
//! - `homeostasis`    = verified_ratio (domains con ground truth / total)
//! - `alert_count`    = domains con records pero 0 verified_records

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// ────────────────────────────────────────────────────────────────────────────────
// TIPOS (serde-compatible con rust-sidecar::modules::meta_orchestrator)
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
    pub logic: String,
}

fn default_logic() -> String {
    "AND".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConditionRule {
    pub metric: String,
    pub operator: String,
    pub threshold: f64,
    pub duration_minutes: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryAction {
    pub action_type: String,
    pub params: serde_json::Value,
    pub wait_seconds: Option<u32>,
    pub tolerant: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionResult {
    pub action_type: String,
    /// "dry_run" | "success" | "recorded" | "failed" — dispatch real por
    /// action_type (emit_recovery_event → Redis, refresh_health_snapshot /
    /// mitochondrial_checkpoint → HTTP al monolito); sin backend → "recorded".
    pub status: String,
    pub executed_at: DateTime<Utc>,
    pub details: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemMetrics {
    pub efficiency: f64,
    pub error_rate: f64,
    pub homeostasis: f64,
    pub alert_count: u32,
    pub timestamp: DateTime<Utc>,
    /// De dónde salieron las métricas: "payload" | "mitochondrial_health" |
    /// "battery_local". Default para compat con payloads que no lo traen.
    #[serde(default = "default_metrics_source")]
    pub source: String,
}

fn default_metrics_source() -> String {
    "unknown".to_string()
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
// POLICY EVALUATOR
// ────────────────────────────────────────────────────────────────────────────────

pub struct PolicyEvaluator;

impl PolicyEvaluator {
    pub fn evaluate(condition: &TriggerCondition, metrics: &SystemMetrics) -> bool {
        let results: Vec<bool> = condition
            .rules
            .iter()
            .map(|rule| Self::evaluate_rule(rule, metrics))
            .collect();

        match condition.logic.as_str() {
            "OR" => results.iter().any(|&r| r),
            _ => results.iter().all(|&r| r),
        }
    }

    pub fn evaluate_rule(rule: &ConditionRule, metrics: &SystemMetrics) -> bool {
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
// ACTION EXECUTOR — dispatch real por action_type
// ────────────────────────────────────────────────────────────────────────────────
//
// Side-effects REALES disponibles hoy:
// - `emit_recovery_event`/`emit_event` → publica `AgentEvent` al stream Redis
//   (`BYEBUT_EVENTS_STREAM`, default `byebut:agent_events`) si `REDIS_URL` está
//   seteada; si no, queda "recorded" (honesto, no finge publicación).
// - `refresh_health_snapshot` → GET al health mitocondrial del monolito.
// - `mitochondrial_checkpoint` → POST al endpoint de checkpoint.
//
// El resto de action_types (`throttle_requests`, `restart_stage`,
// `scale_workers`, `rollback_version`, `apoptosis`, ...) no tienen backend
// real todavía → status "recorded" con nota explícita. Nunca "success" falso.

/// Base URL del API biológico del monolito (sin el path del endpoint).
fn mito_api_base() -> String {
    let health = sidecar_base_url();
    match health.find("/api/biological") {
        Some(idx) => health[..idx].to_string(),
        None => health.trim_end_matches('/').to_string(),
    }
}

fn http_client() -> Option<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(3))
        .build()
        .ok()
}

/// Ejecuta el side-effect real de una acción. Devuelve (status, details).
async fn dispatch_action(action: &RecoveryAction) -> (String, serde_json::Value) {
    match action.action_type.as_str() {
        "emit_recovery_event" | "emit_event" | "emit_alert" => {
            let Some(redis_url) = std::env::var("REDIS_URL")
                .ok()
                .filter(|u| !u.trim().is_empty())
            else {
                return (
                    "recorded".to_string(),
                    serde_json::json!({
                        "note": "REDIS_URL no configurada — evento no publicado",
                        "params": action.params,
                    }),
                );
            };
            let mut event = crate::events::AgentEvent::new("recovery.action", "meta_orchestrator");
            // Infraestructura del deployment → repo local (BYEBUT_REPO →
            // "byebut-remix"), namespacing multi-repo del event bus.
            event.repo = Some(crate::learning::repo_tag());
            event.task_id = action
                .params
                .get("policy_id")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            event.payload = serde_json::json!({
                "action_type": action.action_type,
                "params": action.params,
            });
            match crate::events::publish(&redis_url, &event).await {
                Ok(stream_id) => (
                    "success".to_string(),
                    serde_json::json!({ "stream_id": stream_id, "event": "recovery.action" }),
                ),
                Err(e) => (
                    "failed".to_string(),
                    serde_json::json!({ "error": e.to_string() }),
                ),
            }
        }
        "refresh_health_snapshot" => {
            let url = action
                .params
                .get("url")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| {
                    format!("{}/api/biological/mitochondrial/health", mito_api_base())
                });
            let Some(client) = http_client() else {
                return (
                    "failed".to_string(),
                    serde_json::json!({ "error": "no http client" }),
                );
            };
            match client.get(&url).send().await {
                Ok(resp) => (
                    if resp.status().is_success() {
                        "success"
                    } else {
                        "failed"
                    }
                    .to_string(),
                    serde_json::json!({ "url": url, "status_code": resp.status().as_u16() }),
                ),
                Err(e) => (
                    "failed".to_string(),
                    serde_json::json!({ "url": url, "error": e.to_string() }),
                ),
            }
        }
        "mitochondrial_checkpoint" => {
            // Checkpoint sin process_event propio: el endpoint espera
            // {process_event:{...}} — si el caller no proveyó uno válido,
            // no disparamos un evento vacío que ensucie las métricas.
            let has_event = action
                .params
                .get("process_event")
                .map(|pe| pe.is_object())
                .unwrap_or(false);
            if !has_event {
                return (
                    "recorded".to_string(),
                    serde_json::json!({
                        "note": "checkpoint requiere params.process_event {input_energy, stage_outputs, stage_leakage, stage_errors} — no provisto"
                    }),
                );
            }
            let url = format!(
                "{}/api/biological/mitochondrial/checkpoint",
                mito_api_base()
            );
            let Some(client) = http_client() else {
                return (
                    "failed".to_string(),
                    serde_json::json!({ "error": "no http client" }),
                );
            };
            match client.post(&url).json(&action.params).send().await {
                Ok(resp) => (
                    if resp.status().is_success() {
                        "success"
                    } else {
                        "failed"
                    }
                    .to_string(),
                    serde_json::json!({ "url": url, "status_code": resp.status().as_u16() }),
                ),
                Err(e) => (
                    "failed".to_string(),
                    serde_json::json!({ "url": url, "error": e.to_string() }),
                ),
            }
        }
        other => (
            "recorded".to_string(),
            serde_json::json!({
                "note": format!("action_type '{}' sin dispatcher real — registrado solamente", other),
                "params": action.params,
            }),
        ),
    }
}

pub struct ActionExecutor;

impl ActionExecutor {
    pub async fn execute_action(
        action: &RecoveryAction,
        dry_run: bool,
    ) -> Result<ActionResult, String> {
        if let Some(wait_secs) = action.wait_seconds {
            if !dry_run {
                tokio::time::sleep(tokio::time::Duration::from_secs(wait_secs as u64)).await;
            }
        }

        if dry_run {
            return Ok(ActionResult {
                action_type: action.action_type.clone(),
                status: "dry_run".to_string(),
                executed_at: Utc::now(),
                details: serde_json::json!({
                    "mode": "dry_run",
                    "params": action.params,
                    "note": "simulated — no side effects",
                }),
            });
        }

        let (status, details) = dispatch_action(action).await;
        Ok(ActionResult {
            action_type: action.action_type.clone(),
            status,
            executed_at: Utc::now(),
            details,
        })
    }

    pub async fn execute_sequence(
        actions: &[RecoveryAction],
        dry_run: bool,
    ) -> (Vec<ActionResult>, Vec<String>) {
        let mut executed = Vec::new();
        let mut failed = Vec::new();

        for action in actions {
            match Self::execute_action(action, dry_run).await {
                Ok(result) => {
                    if result.status == "failed" {
                        failed.push(action.action_type.clone());
                        if !action.tolerant.unwrap_or(false) {
                            break;
                        }
                    }
                    executed.push(result);
                }
                Err(_) => {
                    failed.push(action.action_type.clone());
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
// RECOVERY ORCHESTRATOR
// ────────────────────────────────────────────────────────────────────────────────

pub struct RecoveryOrchestrator;

impl RecoveryOrchestrator {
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

    pub async fn execute_policy(
        policy: &RecoveryPolicy,
        current_metrics: Option<&SystemMetrics>,
        dry_run: bool,
    ) -> ExecutionResult {
        let exec_id = Uuid::new_v4();
        let start_time = std::time::Instant::now();

        let (actions_executed, actions_failed) =
            ActionExecutor::execute_sequence(&policy.action_sequence, dry_run).await;

        let status = if actions_failed.is_empty() {
            "completed"
        } else {
            "failed"
        };

        // Sin dispatcher de side-effects no hay delta de eficiencia real que
        // medir — se reporta None en vez de inventar +5%/-2% como el monolito.
        let efficiency_delta = None;

        ExecutionResult {
            execution_id: exec_id,
            policy_id: policy.id,
            status: status.to_string(),
            actions_executed,
            metrics_before: current_metrics.cloned(),
            metrics_after: None,
            efficiency_delta,
            rollback_triggered: false,
            rollback_reason: None,
            duration_ms: start_time.elapsed().as_millis() as u64,
        }
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// DEFAULT POLICY + METRICS COLLECTION
// ────────────────────────────────────────────────────────────────────────────────

/// Policy auto-generada cuando el caller no manda una: dispara si la eficiencia
/// del sistema cae bajo 0.70 O la homeostasis bajo 0.60. Las acciones son
/// telemetría/recorder — el dispatcher real de recovery actions no existe aún.
pub fn default_recovery_policy() -> RecoveryPolicy {
    let now = Utc::now();
    RecoveryPolicy {
        id: Uuid::new_v4(),
        user_id: Uuid::nil(),
        tenant_id: None,
        name: "auto_heal_default".to_string(),
        description: Some(
            "Default policy: trigger on low efficiency (<0.70) or low homeostasis (<0.60)"
                .to_string(),
        ),
        trigger_condition: TriggerCondition {
            logic: "OR".to_string(),
            rules: vec![
                ConditionRule {
                    metric: "efficiency".to_string(),
                    operator: "lt".to_string(),
                    threshold: 0.70,
                    duration_minutes: None,
                },
                ConditionRule {
                    metric: "homeostasis".to_string(),
                    operator: "lt".to_string(),
                    threshold: 0.60,
                    duration_minutes: None,
                },
            ],
        },
        action_sequence: vec![
            RecoveryAction {
                action_type: "refresh_health_snapshot".to_string(),
                params: serde_json::json!({}),
                wait_seconds: None,
                tolerant: Some(true),
            },
            RecoveryAction {
                action_type: "emit_recovery_event".to_string(),
                params: serde_json::json!({ "source": "meta_orchestrator" }),
                wait_seconds: None,
                tolerant: Some(true),
            },
        ],
        enabled: true,
        priority: 100,
        efficiency_threshold: Some(0.70),
        error_rate_threshold: None,
        homeostasis_min: Some(0.60),
        safe_mode: true,
        rollback_threshold: 0.10,
        max_executions_per_day: 10,
        max_rollbacks_per_day: 3,
        last_evaluation_at: None,
        last_execution_at: None,
        execution_count_today: 0,
        rollback_count_today: 0,
        created_at: now,
        updated_at: now,
    }
}

/// Resuelve `SystemMetrics` desde el payload del caller (`metrics` key).
pub fn metrics_from_payload(payload: &serde_json::Value) -> Option<SystemMetrics> {
    payload
        .get("metrics")
        .and_then(|m| serde_json::from_value(m.clone()).ok())
}

fn sidecar_base_url() -> String {
    std::env::var("BYEBUT_MITO_HEALTH_URL")
        .ok()
        .filter(|u| !u.is_empty())
        .or_else(|| {
            std::env::var("RUST_SIDECAR_URL")
                .ok()
                .filter(|u| !u.is_empty())
                .map(|u| {
                    format!(
                        "{}/api/biological/mitochondrial/health",
                        u.trim_end_matches('/')
                    )
                })
        })
        .or_else(|| {
            std::env::var("SIDECAR_URL")
                .ok()
                .filter(|u| !u.is_empty())
                .map(|u| {
                    format!(
                        "{}/api/biological/mitochondrial/health",
                        u.trim_end_matches('/')
                    )
                })
        })
        .unwrap_or_else(|| "http://127.0.0.1:8080/api/biological/mitochondrial/health".to_string())
}

/// Intenta leer health mitocondrial del monolito (rust-sidecar :8080).
/// Devuelve None si el sidecar no responde o el shape no matchea.
async fn fetch_mitochondrial_metrics() -> Option<SystemMetrics> {
    #[derive(Deserialize)]
    struct MitoHealthResponse {
        health_metrics: Option<MitoHealthMetrics>,
        stages: Option<Vec<MitoStage>>,
        apoptosis_queue: Option<Vec<serde_json::Value>>,
    }
    #[derive(Deserialize)]
    struct MitoHealthMetrics {
        energy_efficiency: Option<f64>,
        error_neutralization_rate: Option<f64>,
        homeostasis_score: Option<f64>,
    }
    #[derive(Deserialize)]
    struct MitoStage {
        error_rate: Option<f64>,
    }

    let url = sidecar_base_url();
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(2))
        .build()
        .ok()?;
    let resp = client
        .get(&url)
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?;
    let body: MitoHealthResponse = resp.json().await.ok()?;
    let hm = body.health_metrics?;

    let error_rate = hm
        .error_neutralization_rate
        .map(|r| (1.0 - r).clamp(0.0, 1.0))
        .unwrap_or(0.0);
    let stage_errors = body
        .stages
        .unwrap_or_default()
        .iter()
        .filter(|s| s.error_rate.unwrap_or(0.0) > 0.001)
        .count() as u32;
    let alert_count = stage_errors + body.apoptosis_queue.unwrap_or_default().len() as u32;

    Some(SystemMetrics {
        efficiency: hm.energy_efficiency.unwrap_or(0.0).clamp(0.0, 1.0),
        error_rate,
        homeostasis: hm.homeostasis_score.unwrap_or(0.0).clamp(0.0, 1.0),
        alert_count,
        timestamp: Utc::now(),
        source: "mitochondrial_health".to_string(),
    })
}

/// Fallback local: deriva métricas del battery canónico (dataset real en disco).
fn battery_local_metrics() -> SystemMetrics {
    use crate::learning::battery as batt;

    let qr = batt::quality_report_default();
    let lr = batt::legitimacy_report_default();

    let legit_ratio = lr
        .get("legit_ratio")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let unverified_domains = qr
        .by_domain
        .iter()
        .filter(|d| d.records > 0 && d.verified_records == 0)
        .count() as u32;

    SystemMetrics {
        efficiency: legit_ratio.clamp(0.0, 1.0),
        error_rate: (1.0 - legit_ratio).clamp(0.0, 1.0),
        homeostasis: qr.verified_ratio.clamp(0.0, 1.0),
        alert_count: unverified_domains,
        timestamp: Utc::now(),
        source: "battery_local".to_string(),
    }
}

/// Resuelve SystemMetrics reales. Orden: mitochondrial health (HTTP) → battery
/// local. Nunca inventa: si ambas fallan devuelve ceros con source "unavailable".
pub async fn collect_system_metrics() -> SystemMetrics {
    if let Some(m) = fetch_mitochondrial_metrics().await {
        return m;
    }
    let m = battery_local_metrics();
    if m.efficiency == 0.0 && m.homeostasis == 0.0 {
        // Battery vacío: igual devolvemos las métricas (ceros reales) pero
        // marcamos la fuente para que check_recovery lo muestre honesto.
        let mut m = m;
        m.source = "battery_local_empty".to_string();
        return m;
    }
    m
}

// ────────────────────────────────────────────────────────────────────────────────
// TESTS
// ────────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn metrics(efficiency: f64, error_rate: f64, homeostasis: f64, alerts: u32) -> SystemMetrics {
        SystemMetrics {
            efficiency,
            error_rate,
            homeostasis,
            alert_count: alerts,
            timestamp: Utc::now(),
            source: "test".to_string(),
        }
    }

    #[test]
    fn evaluate_rule_operators() {
        let m = metrics(0.5, 0.2, 0.8, 3);
        let rule = |op: &str, t: f64| ConditionRule {
            metric: "efficiency".to_string(),
            operator: op.to_string(),
            threshold: t,
            duration_minutes: None,
        };
        assert!(PolicyEvaluator::evaluate_rule(&rule("lt", 0.6), &m));
        assert!(!PolicyEvaluator::evaluate_rule(&rule("gt", 0.6), &m));
        assert!(PolicyEvaluator::evaluate_rule(&rule("lte", 0.5), &m));
        assert!(PolicyEvaluator::evaluate_rule(&rule("gte", 0.5), &m));
        assert!(PolicyEvaluator::evaluate_rule(&rule("eq", 0.5), &m));
        assert!(!PolicyEvaluator::evaluate_rule(&rule("eq", 0.51), &m));
    }

    #[test]
    fn evaluate_logic_and_or() {
        let m = metrics(0.5, 0.9, 0.8, 0);
        let mut cond = TriggerCondition {
            logic: "AND".to_string(),
            rules: vec![
                ConditionRule {
                    metric: "efficiency".into(),
                    operator: "lt".into(),
                    threshold: 0.6,
                    duration_minutes: None,
                },
                ConditionRule {
                    metric: "error_rate".into(),
                    operator: "gt".into(),
                    threshold: 0.5,
                    duration_minutes: None,
                },
            ],
        };
        assert!(PolicyEvaluator::evaluate(&cond, &m));
        cond.logic = "OR".to_string();
        cond.rules[1].threshold = 0.99;
        assert!(PolicyEvaluator::evaluate(&cond, &m)); // efficiency rule still true
        cond.rules[0].threshold = 0.1;
        assert!(!PolicyEvaluator::evaluate(&cond, &m));
    }

    #[test]
    fn simulate_policy_reports_conditions() {
        let policy = default_recovery_policy();
        let m = metrics(0.5, 0.1, 0.9, 0);
        let sim = RecoveryOrchestrator::simulate_policy(&policy, &m);
        assert!(sim.would_trigger); // efficiency 0.5 < 0.70
        assert_eq!(sim.conditions_met.len(), 2);
        assert_eq!(sim.actions_would_execute.len(), 2);
    }

    #[tokio::test]
    async fn execute_policy_records_actions() {
        let policy = default_recovery_policy();
        let m = metrics(0.9, 0.01, 0.95, 0);
        let res = RecoveryOrchestrator::execute_policy(&policy, Some(&m), true).await;
        assert_eq!(res.status, "completed");
        assert_eq!(res.actions_executed.len(), 2);
        assert!(res.actions_executed.iter().all(|a| a.status == "dry_run"));
        assert!(res.efficiency_delta.is_none()); // no inventamos deltas
        assert!(res.metrics_before.is_some());
    }

    #[test]
    fn metrics_from_payload_parses() {
        let payload = serde_json::json!({
            "metrics": { "efficiency": 0.8, "error_rate": 0.1, "homeostasis": 0.9, "alert_count": 2, "timestamp": "2026-11-18T00:00:00Z" }
        });
        let m = metrics_from_payload(&payload).expect("metrics should parse");
        assert_eq!(m.efficiency, 0.8);
        assert_eq!(m.source, "unknown"); // default serde
    }

    #[tokio::test]
    async fn collect_system_metrics_never_fails() {
        // Sin sidecar vivo y con battery local: devuelve métricas reales o
        // ceros marcados — nunca paniquea ni inventa.
        let m = collect_system_metrics().await;
        assert!(m.efficiency >= 0.0 && m.efficiency <= 1.0);
        assert!(matches!(
            m.source.as_str(),
            "mitochondrial_health" | "battery_local" | "battery_local_empty"
        ));
    }
}
