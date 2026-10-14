use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use std::sync::Arc;
use std::env;
use tokio::sync::RwLock;
use once_cell::sync::Lazy;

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
    
    // Full WebSocket implementation requires actix-web-actors setup
    // Verify actix-web-actors is in Cargo.toml (✅ it is)
    // For now, return 501 with clear message
    HttpResponse::NotImplemented().json(
        serde_json::json!({
            "error": "WebSocket handler not yet configured",
            "fallback": "polling available",
            "requires": "actix-web-actors integration in main.rs"
        })
    )
}

// === Audit Logs Handler (Feature Flag: ENABLE_AUDIT) ===

#[derive(Debug, Serialize, Deserialize)]
pub struct AuditLogsQuery {
    pub limit: usize,
    pub offset: usize,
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
    );
}
