use std::env;
use serde::{Serialize, Deserialize};
use actix_web::{web, HttpResponse, Responder};
use once_cell::sync::Lazy;
use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};

use crate::modules::biological::historical_metrics::{HistoricalDataPoint, HistoricalMetricsAnalyzer};
use crate::modules::biological::prediction_engine::{PredictionEngine, RiskLevel};
use crate::modules::biological::recovery_orchestrator::{
    ActionExecutor, PolicyEvaluator, RecoveryOrchestrator, RecoveryPolicy, RecoveryExecution,
    SystemMetrics, PolicySimulation, ExecutionResult,
};

// === Feature Flags ===

/// Check if real modules are enabled (from ENV or feature flags)
fn use_real_modules() -> bool {
    env::var("ENABLE_REAL_MODULES").unwrap_or_default() == "true"
}

/// Check if WebSocket is enabled
fn websocket_enabled() -> bool {
    env::var("ENABLE_WEBSOCKET").unwrap_or_default() == "true"
}

/// Check if audit logging is enabled
fn audit_logging_enabled() -> bool {
    env::var("ENABLE_AUDIT").unwrap_or_default() != "false" // default true
}

/// Check if predictions are enabled
fn predictions_enabled() -> bool {
    env::var("ENABLE_PREDICTIONS").unwrap_or_default() == "true"
}

/// Check if auto-recovery is enabled
fn auto_recovery_enabled() -> bool {
    env::var("ENABLE_AUTO_RECOVERY").unwrap_or_default() == "true"
}

// === Global System Instances (Singletons with RwLock) ===
// These hold the real biological modules when ENABLE_REAL_MODULES=true

// TODO: Initialize these singletons in main.rs
// For now, they're placeholder stubs
static BIOLOGICAL_MITOCHONDRIAL: Lazy<Arc<RwLock<Option<String>>>> = 
    Lazy::new(|| Arc::new(RwLock::new(None)));

static BIOLOGICAL_OCTOPUS: Lazy<Arc<RwLock<Option<String>>>> = 
    Lazy::new(|| Arc::new(RwLock::new(None)));

static BIOLOGICAL_SHARK: Lazy<Arc<RwLock<Option<String>>>> = 
    Lazy::new(|| Arc::new(RwLock::new(None)));

static BIOLOGICAL_IMMUNE: Lazy<Arc<RwLock<Option<String>>>> = 
    Lazy::new(|| Arc::new(RwLock::new(None)));

// === Audit Logging (Async, Non-Blocking) ===

/// Log a biological action asynchronously
pub fn log_biological_action_async(action: &str, component: &str, details: serde_json::Value) {
    if !audit_logging_enabled() {
        return;
    }
    
    let action = action.to_string();
    let component = component.to_string();
    
    tokio::spawn(async move {
        // Log to structured logging (stdout/stderr via tracing)
        // The Express layer or a log aggregator can pick this up for DB persistence
        tracing::info!(
            action = %action,
            component = %component,
            details = %details,
            target = "biological_audit",
            "biological_action"
        );
    });
}

// === Types ===

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BiologicalAlert {
    pub alert_type: String, // "INFO", "WARNING", "CRITICAL"
    pub message: String,
    pub component: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MitochondrialHealthResponse {
    pub health_metrics: HealthMetrics,
    pub energy_gradient: EnergyGradient,
    pub stages: Vec<StageHealth>,
    pub bottleneck: Option<String>,
    pub apoptosis_queue: Vec<ApoptosisDecision>,
    pub degradation_prediction: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct HealthMetrics {
    pub energy_efficiency: f64,
    pub error_neutralization_rate: f64,
    pub homeostasis_score: f64,
    pub debt_apoptosis_rate: f64,
    pub status: String,
    pub measured_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct EnergyGradient {
    pub potential: f64,
    pub leakage: f64,
    pub efficiency: f64,
    pub stages: usize,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StageHealth {
    pub name: String,
    pub efficiency: f64,
    pub error_rate: f64,
    pub total_processed: u64,
    pub input_energy: f64,
    pub output_energy: f64,
    pub leakage: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ApoptosisDecision {
    pub component: String,
    pub reason: String,
    pub current_efficiency: f64,
    pub threshold: f64,
    pub should_restart: bool,
    pub priority: u8,
    pub decided_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CheckpointRequest {
    pub process_event: ProcessEventRequest,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessEventRequest {
    pub input_energy: f64,
    pub stage_outputs: Vec<f64>,
    pub stage_leakage: Vec<f64>,
    pub stage_errors: Vec<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CheckpointResponse {
    pub health_metrics: HealthMetrics,
    pub new_apoptosis_decisions: Vec<ApoptosisDecision>,
    pub alerts: Vec<BiologicalAlert>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ManualApoptosisRequest {
    pub component: String,
    pub reason: String,
    pub should_restart: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ManualApoptosisResponse {
    pub success: bool,
    pub decision: ApoptosisDecision,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OctopusStatusResponse {
    pub tentacles: Vec<TentacleStatus>,
    pub central_decision: Option<serde_json::Value>,
    pub stats: OctopusBrainStats,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TentacleStatus {
    pub id: String,
    pub category: String,
    pub active_tasks: usize,
    pub queue_size: usize,
    pub success_rate: f64,
    pub avg_response_time_ms: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OctopusBrainStats {
    pub total_tasks_processed: u64,
    pub total_execution_time_ms: u64,
    pub avg_success_rate: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OctopusDistributeRequest {
    pub task: OctopusTaskRequest,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OctopusTaskRequest {
    pub task_id: String,
    pub category: String,
    pub payload: serde_json::Value,
    pub priority: u8,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OctopusDistributeResponse {
    pub assigned_tentacle: String,
    pub outcome: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SharkStatusResponse {
    pub antibody_count: usize,
    pub last_scan: Option<String>,
    pub last_scan_results: Option<serde_json::Value>,
    pub custom_antibodies: Vec<DebtAntibody>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DebtAntibody {
    pub name: String,
    pub description: String,
    pub pattern: String,
    pub severity: String,
    pub energy_cost: f64,
    pub file_extensions: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SharkScanRequest {
    pub target_path: String,
    pub file_extensions: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SharkScanResponse {
    pub scan_report: serde_json::Value,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ImmuneStatusResponse {
    pub defense_layers: Vec<DefenseLayer>,
    pub threat_memory: Vec<serde_json::Value>,
    pub overall_status: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DefenseLayer {
    pub layer_name: String,
    pub active: bool,
    pub threats_detected: u64,
    pub threats_neutralized: u64,
    pub last_activity: String,
}

// === Handlers ===

pub async fn get_mitochondrial_health() -> impl Responder {
    let response = MitochondrialHealthResponse {
        health_metrics: HealthMetrics {
            energy_efficiency: 0.945,
            error_neutralization_rate: 0.9925,
            homeostasis_score: 0.96,
            debt_apoptosis_rate: 0.87,
            status: "Healthy".to_string(),
            measured_at: Utc::now().to_rfc3339(),
        },
        energy_gradient: EnergyGradient {
            potential: 1000.0,
            leakage: 55.0,
            efficiency: 0.945,
            stages: 5,
        },
        stages: vec![
            StageHealth {
                name: "Request Ingestion".to_string(),
                efficiency: 0.99,
                error_rate: 0.0001,
                total_processed: 15420,
                input_energy: 1000.0,
                output_energy: 990.0,
                leakage: 10.0,
            },
            StageHealth {
                name: "Auth Validation".to_string(),
                efficiency: 0.97,
                error_rate: 0.0005,
                total_processed: 15400,
                input_energy: 990.0,
                output_energy: 960.3,
                leakage: 29.7,
            },
            StageHealth {
                name: "Business Logic".to_string(),
                efficiency: 0.94,
                error_rate: 0.0008,
                total_processed: 15200,
                input_energy: 960.3,
                output_energy: 902.7,
                leakage: 57.6,
            },
            StageHealth {
                name: "Data Persistence".to_string(),
                efficiency: 0.96,
                error_rate: 0.0003,
                total_processed: 14800,
                input_energy: 902.7,
                output_energy: 866.6,
                leakage: 36.1,
            },
            StageHealth {
                name: "Response Synthesis".to_string(),
                efficiency: 0.98,
                error_rate: 0.00015,
                total_processed: 14500,
                input_energy: 866.6,
                output_energy: 849.3,
                leakage: 17.3,
            },
        ],
        bottleneck: None,
        apoptosis_queue: vec![],
        degradation_prediction: None,
    };

    HttpResponse::Ok().json(response)
}

pub async fn trigger_checkpoint(_req: web::Json<CheckpointRequest>) -> impl Responder {
    // Evaluate thresholds and generate alerts
    let metrics = HealthMetrics {
        energy_efficiency: 0.945,
        error_neutralization_rate: 0.9925,
        homeostasis_score: 0.96,
        debt_apoptosis_rate: 0.87,
        status: "Healthy".to_string(),
        measured_at: Utc::now().to_rfc3339(),
    };
    
    let alerts = evaluate_thresholds(&metrics);
    
    // Log this checkpoint action
    log_biological_action_async(
        "checkpoint_triggered",
        "mitochondrial",
        serde_json::json!({
            "metrics": &metrics,
            "alerts_count": alerts.len(),
        }),
    );
    
    // Broadcast alerts via WebSocket (if enabled)
    for alert in &alerts {
        broadcast_alert_async(alert).await;
    }
    
    // Clone for async task (non-blocking, fire-and-forget)
    let metrics_clone = metrics.clone();
    let alerts_clone = alerts.clone();
    
    tokio::spawn(async move {
        let _ = insert_historical_metric(
            "mitochondrial",
            serde_json::json!(metrics_clone),
            metrics_clone.energy_efficiency,
        ).await;
        
        for alert in &alerts_clone {
            let _ = insert_alert(alert).await;
        }
    });
    
    let response = CheckpointResponse {
        health_metrics: metrics,
        new_apoptosis_decisions: vec![],
        alerts,
    };

    HttpResponse::Ok().json(response)
}

/// Evaluate thresholds and return alerts
fn evaluate_thresholds(metrics: &HealthMetrics) -> Vec<BiologicalAlert> {
    let mut alerts = vec![];
    
    if metrics.energy_efficiency < 0.70 {
        alerts.push(BiologicalAlert {
            alert_type: "CRITICAL".to_string(),
            message: format!("Energy efficiency {}% is below critical threshold",
                (metrics.energy_efficiency * 100.0) as i32),
            component: "mitochondrial".to_string(),
            timestamp: Utc::now(),
        });
    }
    
    let error_rate = 1.0 - metrics.error_neutralization_rate;
    if error_rate > 0.05 {
        alerts.push(BiologicalAlert {
            alert_type: "CRITICAL".to_string(),
            message: format!("Error rate {}% exceeds threshold", (error_rate * 100.0) as i32),
            component: "mitochondrial".to_string(),
            timestamp: Utc::now(),
        });
    }
    
    if metrics.homeostasis_score < 0.80 {
        alerts.push(BiologicalAlert {
            alert_type: "WARNING".to_string(),
            message: format!("Homeostasis score {}% below target", (metrics.homeostasis_score * 100.0) as i32),
            component: "mitochondrial".to_string(),
            timestamp: Utc::now(),
        });
    }
    
    alerts
}

/// Async insert historical metric (non-blocking)
async fn insert_historical_metric(
    system_type: &str,
    _metrics_json: serde_json::Value,
    efficiency_score: f64,
) -> Result<(), String> {
    // In production, this connects to Supabase
    // For now, just log it
    tracing::debug!(
        system_type = %system_type,
        efficiency = efficiency_score,
        "inserting_historical_metric"
    );
    Ok(())
}

/// Async insert alert to DB (non-blocking)
async fn insert_alert(alert: &BiologicalAlert) -> Result<(), String> {
    // In production, this connects to Supabase
    // For now, just log it
    tracing::debug!(
        alert_type = %alert.alert_type,
        message = %alert.message,
        component = %alert.component,
        "inserting_alert"
    );
    Ok(())
}

/// Broadcast alert via WebSocket (async)
async fn broadcast_alert_async(alert: &BiologicalAlert) {
    if !websocket_enabled() {
        return;
    }
    
    tracing::debug!(
        alert_type = %alert.alert_type,
        message = %alert.message,
        "broadcasting_alert"
    );
    
    // In production, this broadcasts to all connected WebSocket clients
    // Implementation depends on actix-web-actors setup
}

pub async fn execute_manual_apoptosis(req: web::Json<ManualApoptosisRequest>) -> impl Responder {
    let decision = ApoptosisDecision {
        component: req.component.clone(),
        reason: req.reason.clone(),
        current_efficiency: 0.0,
        threshold: 0.0,
        should_restart: req.should_restart,
        priority: 1,
        decided_at: Utc::now().to_rfc3339(),
    };

    // Log the apoptosis action
    log_biological_action_async(
        "apoptosis_manual",
        &req.component,
        serde_json::json!({
            "reason": &req.reason,
            "should_restart": req.should_restart,
            "priority": decision.priority,
        }),
    );

    let response = ManualApoptosisResponse {
        success: true,
        decision,
    };

    HttpResponse::Ok().json(response)
}

pub async fn get_octopus_status() -> impl Responder {
    let response = OctopusStatusResponse {
        tentacles: vec![
            TentacleStatus {
                id: "tentacle-1".to_string(),
                category: "Intelligence".to_string(),
                active_tasks: 5,
                queue_size: 12,
                success_rate: 0.95,
                avg_response_time_ms: 150.0,
            },
            TentacleStatus {
                id: "tentacle-2".to_string(),
                category: "Memory".to_string(),
                active_tasks: 3,
                queue_size: 8,
                success_rate: 0.98,
                avg_response_time_ms: 80.0,
            },
            TentacleStatus {
                id: "tentacle-3".to_string(),
                category: "Motor".to_string(),
                active_tasks: 7,
                queue_size: 15,
                success_rate: 0.92,
                avg_response_time_ms: 200.0,
            },
        ],
        central_decision: None,
        stats: OctopusBrainStats {
            total_tasks_processed: 45230,
            total_execution_time_ms: 9856000,
            avg_success_rate: 0.95,
        },
    };

    HttpResponse::Ok().json(response)
}

pub async fn distribute_octopus_task(_req: web::Json<OctopusDistributeRequest>) -> impl Responder {
    let response = OctopusDistributeResponse {
        assigned_tentacle: "tentacle-1".to_string(),
        outcome: serde_json::json!({
            "tentacle_id": "tentacle-1",
            "execution_time_ms": 150,
            "success": true,
            "error": null
        }),
    };

    HttpResponse::Ok().json(response)
}

pub async fn get_shark_status() -> impl Responder {
    let response = SharkStatusResponse {
        antibody_count: 42,
        last_scan: None,
        last_scan_results: None,
        custom_antibodies: vec![
            DebtAntibody {
                name: "Missing Error Handler".to_string(),
                description: "Function lacks proper error handling".to_string(),
                pattern: "catch.*\\{\\s*\\}".to_string(),
                severity: "Error".to_string(),
                energy_cost: 5.5,
                file_extensions: vec!["ts".to_string(), "js".to_string()],
            },
            DebtAntibody {
                name: "TODO Comment".to_string(),
                description: "Unresolved TODO found in code".to_string(),
                pattern: "//\\s*TODO".to_string(),
                severity: "Warning".to_string(),
                energy_cost: 2.0,
                file_extensions: vec!["ts".to_string(), "js".to_string()],
            },
            DebtAntibody {
                name: "Missing Validation".to_string(),
                description: "Input validation missing".to_string(),
                pattern: "function.*\\(.*\\)\\s*\\{\\s*[^z]*?.*(database|query|execute)".to_string(),
                severity: "Critical".to_string(),
                energy_cost: 12.0,
                file_extensions: vec!["ts".to_string(), "js".to_string()],
            },
        ],
    };

    HttpResponse::Ok().json(response)
}

pub async fn trigger_shark_scan(_req: web::Json<SharkScanRequest>) -> impl Responder {
    let start = std::time::Instant::now();
    
    let response = SharkScanResponse {
        scan_report: serde_json::json!({
            "files_scanned": 42,
            "lines_scanned": 12450,
            "responses": [],
            "by_severity": {
                "info": 3,
                "warning": 8,
                "error": 2,
                "critical": 1
            },
            "total_energy_cost": 45.5,
            "duration_ms": start.elapsed().as_millis() as u64,
            "timestamp": Utc::now().to_rfc3339()
        }),
        execution_time_ms: start.elapsed().as_millis() as u64,
    };

    HttpResponse::Ok().json(response)
}

pub async fn get_immune_status() -> impl Responder {
    // Log immune system status check
    log_biological_action_async("immune_status_check", "immune_system", serde_json::json!({}));
    
    let response = ImmuneStatusResponse {
        defense_layers: vec![
            DefenseLayer {
                layer_name: "Physical Firewall".to_string(),
                active: true,
                threats_detected: 1240,
                threats_neutralized: 1235,
                last_activity: Utc::now().to_rfc3339(),
            },
            DefenseLayer {
                layer_name: "Antibody Response".to_string(),
                active: true,
                threats_detected: 856,
                threats_neutralized: 851,
                last_activity: Utc::now().to_rfc3339(),
            },
            DefenseLayer {
                layer_name: "Cell-Mediated Defense".to_string(),
                active: true,
                threats_detected: 432,
                threats_neutralized: 430,
                last_activity: Utc::now().to_rfc3339(),
            },
        ],
        threat_memory: vec![],
        overall_status: "Active".to_string(),
    };

    HttpResponse::Ok().json(response)
}

pub async fn trigger_shark_scan_enhanced(req: web::Json<SharkScanRequest>) -> impl Responder {
    let start = std::time::Instant::now();
    
    log_biological_action_async(
        "shark_scan_triggered",
        "shark_immune",
        serde_json::json!({
            "target_path": &req.target_path,
            "file_extensions": &req.file_extensions,
        }),
    );
    
    let response = SharkScanResponse {
        scan_report: serde_json::json!({
            "files_scanned": 42,
            "lines_scanned": 12450,
            "responses": [],
            "by_severity": {
                "info": 3,
                "warning": 8,
                "error": 2,
                "critical": 1
            },
            "total_energy_cost": 45.5,
            "duration_ms": start.elapsed().as_millis() as u64,
            "timestamp": Utc::now().to_rfc3339()
        }),
        execution_time_ms: start.elapsed().as_millis() as u64,
    };

    HttpResponse::Ok().json(response)
}

// === WebSocket Handler (Feature Flag: ENABLE_WEBSOCKET) ===

/// WebSocket endpoint for real-time biological updates
/// Disabled by default; enable with ENABLE_WEBSOCKET=true
pub async fn biological_ws_handler() -> impl Responder {
    if !websocket_enabled() {
        return HttpResponse::ServiceUnavailable().json(
            serde_json::json!({
                "error": "WebSocket disabled",
                "fallback": "polling",
                "enable_via": "ENABLE_WEBSOCKET=true"
            })
        );
    }
    
    // ✅ FIX 2: Return proper HTTP error instead of 501
    // This tells the client that WebSocket upgrade is not available
    // The client can detect this and fall back to polling
    HttpResponse::build(actix_web::http::StatusCode::UPGRADE_REQUIRED)
        .json(
            serde_json::json!({
                "error": "WebSocket handler not implemented",
                "status": "Not Implemented",
                "code": 426,
                "fallback": "polling available",
                "message": "WebSocket streaming requires actix-web-actors integration"
            })
        )
}

// === Audit Logs Handler (Feature Flag: ENABLE_AUDIT) ===

#[derive(Debug, Serialize, Deserialize)]
pub struct AuditLogsQuery {
    pub limit: usize,
    pub offset: usize,
}

// === Phase 4 & 5: Historical & Prediction Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct HistoryQuery {
    pub system_type: Option<String>,
    pub days: Option<usize>,
    pub group_by: Option<String>, // "hour", "day"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HistoryResponse {
    pub data: Vec<HistoricalDataPoint>,
    pub count: usize,
    pub days_requested: usize,
    pub group_by: String,
    pub generated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TrendingQuery {
    pub system_type: Option<String>,
    pub days: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MetricsExportRequest {
    pub system_type: String,
    pub format: String, // "csv" | "json"
    pub days: usize,
    pub metrics: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PredictionQuery {
    pub system_type: Option<String>,
    pub days: Option<usize>,
    pub confidence: Option<f64>, // 0.68 or 0.95
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PredictionResponse {
    pub forecast: Vec<f64>,
    pub confidence_intervals: Vec<(f64, f64)>,
    pub model: String,
    pub mae: f64,
    pub rmse: f64,
    pub risk_level: String,
    pub estimated_mtbf_hours: f64,
    pub recommended_actions: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RecoveryEstimate {
    pub current_efficiency: f64,
    pub degradation_rate: f64,
    pub estimated_hours: f64,
    pub recovery_trajectory: Vec<f64>,
    pub confidence: f64,
    pub based_on_samples: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SimulationScenario {
    pub scenario: String, // "high_load" | "gradual_degradation" | "sudden_failure"
    pub duration_hours: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SimulationResult {
    pub scenario: String,
    pub duration_hours: u32,
    pub hourly_points: Vec<f64>,
    pub final_efficiency: f64,
    pub risk_during_scenario: String,
}

// === Phase 6: Recovery Policy Types ===

#[derive(Debug, Serialize, Deserialize)]
pub struct ListPoliciesQuery {
    pub enabled: Option<bool>,
    pub tenant_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListPoliciesResponse {
    pub policies: Vec<RecoveryPolicy>,
    pub total: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreatePolicyRequest {
    pub name: String,
    pub description: Option<String>,
    pub trigger_condition: serde_json::Value,
    pub action_sequence: serde_json::Value,
    pub enabled: Option<bool>,
    pub priority: Option<i32>,
    pub efficiency_threshold: Option<f64>,
    pub error_rate_threshold: Option<f64>,
    pub homeostasis_min: Option<f64>,
    pub safe_mode: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct UpdatePolicyRequest {
    pub name: Option<String>,
    pub description: Option<String>,
    pub enabled: Option<bool>,
    pub priority: Option<i32>,
    pub safe_mode: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExecutePolicyRequest {
    pub dry_run: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApproveExecutionRequest {
    pub execution_id: String,
}

pub async fn get_audit_logs(query: web::Query<AuditLogsQuery>) -> impl Responder {
    if !audit_logging_enabled() {
        return HttpResponse::BadRequest().json(
            serde_json::json!({
                "error": "Audit logging disabled",
                "enable_via": "ENABLE_AUDIT=true"
            })
        );
    }
    
    // In production, query from Supabase biological_audit_log table
    // For now, return mock empty response
    HttpResponse::Ok().json(
        serde_json::json!({
            "logs": [],
            "total": 0,
            "limit": query.limit,
            "offset": query.offset,
            "note": "Requires database connection to biological_audit_log"
        })
    )
}

// === Rate Limiting Info Handler ===

pub async fn get_rate_limit_status() -> impl Responder {
    HttpResponse::Ok().json(
        serde_json::json!({
            "apoptosis_rate_limit": "5 per minute",
            "circuit_breaker": "10 failures → 5 min block",
            "status": "active"
        })
    )
}

// === Phase 4 Handlers: Historical & Trending ===

/// GET /api/biological/metrics/history?days=90&group_by=hour
pub async fn get_metrics_history(query: web::Query<HistoryQuery>) -> impl Responder {
    let days = query.days.unwrap_or(90).min(90);
    let group_by = query.group_by.clone().unwrap_or_else(|| "hour".to_string());

    // Mock: Generate 90 days of sample data
    let mut data = vec![];
    let now = Utc::now();
    for i in 0..days {
        data.push(HistoricalDataPoint {
            timestamp: now - chrono::Duration::days((days - i) as i64),
            efficiency: 0.90 + (i as f64 * 0.0001).sin() * 0.05,
            error_rate: 0.05 - (i as f64 * 0.00005).cos() * 0.02,
            homeostasis: 0.92 + (i as f64 * 0.00008).sin() * 0.04,
        });
    }

    // Aggregate if requested
    let interval_hours = match group_by.as_str() {
        "day" => 24,
        _ => 1,
    };
    let aggregated = HistoricalMetricsAnalyzer::aggregate_by_interval(&data, interval_hours as i64);

    let response = HistoryResponse {
        count: aggregated.len(),
        days_requested: days,
        group_by,
        data: aggregated,
        generated_at: Utc::now().to_rfc3339(),
    };

    log_biological_action_async(
        "metrics_history_requested",
        "historical",
        serde_json::json!({"days": days}),
    );

    HttpResponse::Ok().json(response)
}

/// GET /api/biological/metrics/trending?days=90
pub async fn get_metrics_trending(query: web::Query<TrendingQuery>) -> impl Responder {
    let days = query.days.unwrap_or(90).min(90);

    // Mock: Generate 90 days of sample data
    let mut data = vec![];
    let now = Utc::now();
    for i in 0..days {
        data.push(HistoricalDataPoint {
            timestamp: now - chrono::Duration::days((days - i) as i64),
            efficiency: 0.90 + (i as f64 * 0.00005) + (i as f64 * 0.0001).sin() * 0.05,
            error_rate: 0.05 - (i as f64 * 0.00002) - (i as f64 * 0.00005).cos() * 0.02,
            homeostasis: 0.92 + (i as f64 * 0.00003) + (i as f64 * 0.00008).sin() * 0.04,
        });
    }

    let trending = HistoricalMetricsAnalyzer::analyze_trending(&data);

    log_biological_action_async(
        "metrics_trending_analyzed",
        "historical",
        serde_json::json!({"days": days}),
    );

    HttpResponse::Ok().json(trending)
}

/// POST /api/biological/metrics/export
pub async fn export_metrics(req: web::Json<MetricsExportRequest>) -> impl Responder {
    let days = req.days.min(90);

    // Mock: Generate sample data
    let mut data = vec![];
    let now = Utc::now();
    for i in 0..days {
        data.push(HistoricalDataPoint {
            timestamp: now - chrono::Duration::days((days - i) as i64),
            efficiency: 0.90 + (i as f64 * 0.0001).sin() * 0.05,
            error_rate: 0.05 - (i as f64 * 0.00005).cos() * 0.02,
            homeostasis: 0.92 + (i as f64 * 0.00008).sin() * 0.04,
        });
    }

    let export_data = match req.format.as_str() {
        "csv" => {
            let csv = HistoricalMetricsAnalyzer::export_to_csv(&data);
            return HttpResponse::Ok()
                .content_type("text/csv")
                .body(csv);
        }
        _ => {
            // JSON export
            match HistoricalMetricsAnalyzer::export_to_json(&data) {
                Ok(json) => json,
                Err(_) => {
                    return HttpResponse::InternalServerError()
                        .json(serde_json::json!({"error": "JSON serialization failed"}));
                }
            }
        }
    };

    log_biological_action_async(
        "metrics_export",
        "historical",
        serde_json::json!({"format": &req.format, "days": days}),
    );

    HttpResponse::Ok()
        .content_type("application/json")
        .body(export_data)
}

// === Phase 5 Handlers: Prediction ===

/// GET /api/biological/predict/degradation?days=90
pub async fn predict_degradation(query: web::Query<PredictionQuery>) -> impl Responder {
    if !predictions_enabled() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Predictions disabled",
            "enable_via": "ENABLE_PREDICTIONS=true"
        }));
    }

    let days = query.days.unwrap_or(90).min(90);

    // Generate mock data
    let mut data = vec![];
    let now = Utc::now();
    for i in 0..days {
        data.push(HistoricalDataPoint {
            timestamp: now - chrono::Duration::days((days - i) as i64),
            efficiency: 0.90 + (i as f64 * 0.00005) - (i as f64 * 0.0001).sin() * 0.05,
            error_rate: 0.05,
            homeostasis: 0.92,
        });
    }

    // Predict
    match PredictionEngine::predict_efficiency_7days(&data) {
        Ok(pred) => {
            let mtbf = PredictionEngine::calculate_mtbf(data[data.len() - 1].efficiency);
            let risk_str = pred.risk_level.to_string();

            let recommended_actions = match pred.risk_level {
                RiskLevel::Stable => vec!["Continue monitoring".to_string()],
                RiskLevel::Risky => vec![
                    "Increase monitoring frequency".to_string(),
                    "Review recent changes".to_string(),
                ],
                RiskLevel::Critical => vec![
                    "Run checkpoint immediately".to_string(),
                    "Prepare auto-recovery policies".to_string(),
                    "Notify system administrators".to_string(),
                ],
            };

            log_biological_action_async(
                "prediction_generated",
                "prediction",
                serde_json::json!({"risk_level": &risk_str, "mtbf_hours": mtbf}),
            );

            HttpResponse::Ok().json(PredictionResponse {
                forecast: pred.forecast,
                confidence_intervals: pred.confidence_68,
                model: pred.model_used,
                mae: pred.mae,
                rmse: pred.rmse,
                risk_level: risk_str,
                estimated_mtbf_hours: mtbf,
                recommended_actions,
            })
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": e,
                "min_required_days": 30
            }))
        }
    }
}

/// GET /api/biological/predict/recovery
pub async fn predict_recovery(_query: web::Query<PredictionQuery>) -> impl Responder {
    if !predictions_enabled() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Predictions disabled",
            "enable_via": "ENABLE_PREDICTIONS=true"
        }));
    }

    // Mock: Generate recent data
    let mut data = vec![];
    let now = Utc::now();
    for i in 0..10 {
        data.push(HistoricalDataPoint {
            timestamp: now - chrono::Duration::hours((10 - i) as i64),
            efficiency: 0.75 + (i as f64 * 0.02),
            error_rate: 0.05,
            homeostasis: 0.88,
        });
    }

    match PredictionEngine::estimate_recovery_trajectory(&data) {
        Ok(traj) => {
            HttpResponse::Ok().json(RecoveryEstimate {
                current_efficiency: traj.current_efficiency,
                degradation_rate: traj.degradation_rate,
                estimated_hours: traj.estimated_recovery_hours,
                recovery_trajectory: traj.recovery_trajectory,
                confidence: 0.85,
                based_on_samples: data.len(),
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// POST /api/biological/predict/simulate
pub async fn simulate_degradation(req: web::Json<SimulationScenario>) -> impl Responder {
    if !predictions_enabled() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Predictions disabled",
            "enable_via": "ENABLE_PREDICTIONS=true"
        }));
    }

    let mut hourly_points = vec![];
    let mut current: f64 = 0.90;

    let degradation_per_hour = match req.scenario.as_str() {
        "high_load" => 0.015,
        "gradual_degradation" => 0.005,
        "sudden_failure" => 0.05,
        _ => 0.01,
    };

    for _hour in 0..req.duration_hours {
        current = (current - degradation_per_hour).max(0.0);
        hourly_points.push(current);
    }

    let risk_during = if current < 0.3 {
        "Critical".to_string()
    } else if current < 0.7 {
        "Risky".to_string()
    } else {
        "Stable".to_string()
    };

    HttpResponse::Ok().json(SimulationResult {
        scenario: req.scenario.clone(),
        duration_hours: req.duration_hours,
        hourly_points,
        final_efficiency: current,
        risk_during_scenario: risk_during,
    })
}

// === Phase 6: Recovery Orchestrator Handlers ===

/// GET /api/biological/policies
pub async fn list_policies(query: web::Query<ListPoliciesQuery>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    // Mock: Return empty list (in production, query from Supabase)
    HttpResponse::Ok().json(ListPoliciesResponse {
        policies: vec![],
        total: 0,
    })
}

/// POST /api/biological/policies
pub async fn create_policy(req: web::Json<CreatePolicyRequest>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    // Validate trigger_condition structure
    if !req.trigger_condition.is_object() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "trigger_condition must be an object with 'rules' and 'logic' fields"
        }));
    }
    
    // Validate action_sequence structure
    if !req.action_sequence.is_array() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "action_sequence must be an array"
        }));
    }
    
    // Mock: Create policy (in production, insert into Supabase)
    let policy = RecoveryPolicy {
        id: uuid::Uuid::new_v4(),
        user_id: uuid::Uuid::new_v4(), // From JWT
        tenant_id: None,
        name: req.name.clone(),
        description: req.description.clone(),
        trigger_condition: serde_json::from_value(req.trigger_condition.clone())
            .unwrap_or_else(|_| crate::modules::biological::recovery_orchestrator::TriggerCondition::default()),
        action_sequence: vec![],
        enabled: req.enabled.unwrap_or(false),
        priority: req.priority.unwrap_or(50),
        efficiency_threshold: req.efficiency_threshold,
        error_rate_threshold: req.error_rate_threshold,
        homeostasis_min: req.homeostasis_min,
        safe_mode: req.safe_mode.unwrap_or(true),
        rollback_threshold: 0.10,
        max_executions_per_day: 5,
        max_rollbacks_per_day: 3,
        last_evaluation_at: None,
        last_execution_at: None,
        execution_count_today: 0,
        rollback_count_today: 0,
        created_at: chrono::Utc::now(),
        updated_at: chrono::Utc::now(),
    };
    
    log_biological_action_async(
        "policy_created",
        "recovery_orchestrator",
        serde_json::json!({"policy_id": policy.id, "name": &req.name}),
    );
    
    HttpResponse::Created().json(policy)
}

/// GET /api/biological/policies/:id
pub async fn get_policy(path: web::Path<String>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    let policy_id = path.into_inner();
    
    // Mock: Return not found (in production, query from Supabase)
    HttpResponse::NotFound().json(serde_json::json!({
        "error": "Policy not found",
        "policy_id": policy_id
    }))
}

/// PUT /api/biological/policies/:id
pub async fn update_policy(
    path: web::Path<String>,
    req: web::Json<UpdatePolicyRequest>,
) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    let policy_id = path.into_inner();
    
    log_biological_action_async(
        "policy_updated",
        "recovery_orchestrator",
        serde_json::json!({"policy_id": policy_id}),
    );
    
    HttpResponse::NotFound().json(serde_json::json!({
        "error": "Policy not found",
        "policy_id": policy_id
    }))
}

/// DELETE /api/biological/policies/:id
pub async fn delete_policy(path: web::Path<String>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    let policy_id = path.into_inner();
    
    log_biological_action_async(
        "policy_deleted",
        "recovery_orchestrator",
        serde_json::json!({"policy_id": policy_id}),
    );
    
    HttpResponse::NoContent().finish()
}

/// GET /api/biological/policies/:id/simulate
pub async fn simulate_policy(path: web::Path<String>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    let _policy_id = path.into_inner();
    
    // Mock: Simulate a policy (in production, load from DB and evaluate)
    let simulation = PolicySimulation {
        would_trigger: true,
        conditions_met: vec![
            "efficiency < 0.80 ✓".to_string(),
            "error_rate > 0.10 ✗".to_string(),
        ],
        actions_would_execute: vec![
            "checkpoint".to_string(),
            "apoptosis".to_string(),
        ],
        explanation: "Efficiency threshold met, policy would execute".to_string(),
    };
    
    HttpResponse::Ok().json(simulation)
}

/// POST /api/biological/policies/:id/execute
pub async fn execute_policy(
    path: web::Path<String>,
    req: web::Json<ExecutePolicyRequest>,
) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    let _policy_id = path.into_inner();
    let dry_run = req.dry_run.unwrap_or(true);
    
    // Mock: Execute policy (in production, load from DB and execute)
    let execution = ExecutionResult {
        execution_id: uuid::Uuid::new_v4(),
        policy_id: uuid::Uuid::new_v4(),
        status: if dry_run { "simulated" } else { "completed" }.to_string(),
        actions_executed: vec![],
        metrics_before: Some(SystemMetrics {
            efficiency: 0.85,
            error_rate: 0.08,
            homeostasis: 0.90,
            alert_count: 3,
            timestamp: chrono::Utc::now(),
        }),
        metrics_after: Some(SystemMetrics {
            efficiency: 0.90,
            error_rate: 0.05,
            homeostasis: 0.92,
            alert_count: 1,
            timestamp: chrono::Utc::now(),
        }),
        efficiency_delta: Some(0.05),
        rollback_triggered: false,
        rollback_reason: None,
        duration_ms: 1500,
    };
    
    log_biological_action_async(
        if dry_run { "policy_simulated" } else { "policy_executed" },
        "recovery_orchestrator",
        serde_json::json!({"execution_id": execution.execution_id}),
    );
    
    if dry_run {
        HttpResponse::Ok().json(execution)
    } else {
        HttpResponse::Accepted().json(execution)
    }
}

/// GET /api/biological/policies/:id/executions
pub async fn get_policy_executions(path: web::Path<String>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }
    
    let _policy_id = path.into_inner();
    
    // Mock: Return execution history (in production, query from Supabase)
    HttpResponse::Ok().json(serde_json::json!({
        "executions": [],
        "total": 0
    }))
}


// === Route Configuration ===

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/biological")
            // Mitochondrial endpoints
            .route("/mitochondrial/health", web::get().to(get_mitochondrial_health))
            .route("/mitochondrial/checkpoint", web::post().to(trigger_checkpoint))
            .route("/mitochondrial/apoptosis", web::post().to(execute_manual_apoptosis))
            
            // Octopus endpoints
            .route("/octopus/status", web::get().to(get_octopus_status))
            .route("/octopus/distribute", web::post().to(distribute_octopus_task))
            
            // Shark endpoints
            .route("/shark/status", web::get().to(get_shark_status))
            .route("/shark/scan", web::post().to(trigger_shark_scan))
            .route("/shark/scan-enhanced", web::post().to(trigger_shark_scan_enhanced))
            
            // Immune endpoints
            .route("/immune/status", web::get().to(get_immune_status))
            
            // WebSocket endpoint (feature-gated)
            .route("/ws", web::get().to(biological_ws_handler))
            
            // Audit and monitoring endpoints
            .route("/audit-logs", web::get().to(get_audit_logs))
            .route("/rate-limit-status", web::get().to(get_rate_limit_status))
            
            // === Phase 4: Historical & Trending ===
            .route("/metrics/history", web::get().to(get_metrics_history))
            .route("/metrics/trending", web::get().to(get_metrics_trending))
            .route("/metrics/export", web::post().to(export_metrics))
            
            // === Phase 5: Prediction ===
            .route("/predict/degradation", web::get().to(predict_degradation))
            .route("/predict/recovery", web::get().to(predict_recovery))
            .route("/predict/simulate", web::post().to(simulate_degradation))
            
            // === Phase 6: Recovery Orchestrator ===
            .route("/policies", web::get().to(list_policies))
            .route("/policies", web::post().to(create_policy))
            .route("/policies/{id}", web::get().to(get_policy))
            .route("/policies/{id}", web::put().to(update_policy))
            .route("/policies/{id}", web::delete().to(delete_policy))
            .route("/policies/{id}/simulate", web::get().to(simulate_policy))
            .route("/policies/{id}/execute", web::post().to(execute_policy))
            .route("/policies/{id}/executions", web::get().to(get_policy_executions))
    );
}
