use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::env;
use std::sync::{Arc, Mutex, OnceLock};

use crate::autonomous::subagents::SubagentOrchestrator;
use crate::modules::biological::historical_metrics::{
    HistoricalDataPoint, HistoricalMetricsAnalyzer,
};
use crate::modules::biological::prediction_engine::{PredictionEngine, RiskLevel};
use crate::modules::biological::{
    BiologicalImmuneSystem, MitochondrialSystem, OctopusBrain, OctopusTask, SharkImmuneSystem,
    TaskCategory, ThreatSeverity, ThreatType,
};
use crate::modules::meta_orchestrator::{
    ExecutionResult, RecoveryAction, RecoveryOrchestrator, RecoveryPolicy, SystemMetrics,
    TriggerCondition,
};
use crate::swarm::SwarmOrchestrator;
use crate::tick_scheduler::TickScheduler;

// === Feature Flags ===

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

// === Global System Instances (Singletons) ===
// Motores biológicos REALES — antes eran stubs mock. Se inicializan lazy en el
// primer request y el feeder (`run_biological_feeder`) alimenta el
// MitochondrialSystem con telemetría viva de swarm/tick/subagents.

pub(crate) fn mito_system() -> &'static Mutex<MitochondrialSystem> {
    static MITO: OnceLock<Mutex<MitochondrialSystem>> = OnceLock::new();
    MITO.get_or_init(|| Mutex::new(MitochondrialSystem::new()))
}

fn policy_store() -> &'static Mutex<HashMap<uuid::Uuid, RecoveryPolicy>> {
    static STORE: OnceLock<Mutex<HashMap<uuid::Uuid, RecoveryPolicy>>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn execution_store() -> &'static Mutex<Vec<ExecutionResult>> {
    static STORE: OnceLock<Mutex<Vec<ExecutionResult>>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(Vec::new()))
}

fn octopus_brain() -> &'static Mutex<OctopusBrain> {
    static BRAIN: OnceLock<Mutex<OctopusBrain>> = OnceLock::new();
    BRAIN.get_or_init(|| Mutex::new(OctopusBrain::new()))
}

fn shark_system() -> &'static Mutex<SharkImmuneSystem> {
    static SHARK: OnceLock<Mutex<SharkImmuneSystem>> = OnceLock::new();
    SHARK.get_or_init(|| Mutex::new(SharkImmuneSystem::new()))
}

fn immune_system() -> &'static Arc<BiologicalImmuneSystem> {
    static IMMUNE: OnceLock<Arc<BiologicalImmuneSystem>> = OnceLock::new();
    IMMUNE.get_or_init(|| Arc::new(BiologicalImmuneSystem::new()))
}

fn last_shark_scan() -> &'static Mutex<Option<serde_json::Value>> {
    static LAST: OnceLock<Mutex<Option<serde_json::Value>>> = OnceLock::new();
    LAST.get_or_init(|| Mutex::new(None))
}

fn last_octopus_decision() -> &'static Mutex<Option<String>> {
    static LAST: OnceLock<Mutex<Option<String>>> = OnceLock::new();
    LAST.get_or_init(|| Mutex::new(None))
}

/// Entrada del audit log biológico (en memoria, efímera — se pierde en restart).
#[derive(Debug, Clone, Serialize)]
pub struct AuditLogEntry {
    pub timestamp: DateTime<Utc>,
    pub action: String,
    pub component: String,
    pub details: serde_json::Value,
}

fn audit_log() -> &'static Mutex<VecDeque<AuditLogEntry>> {
    static LOG: OnceLock<Mutex<VecDeque<AuditLogEntry>>> = OnceLock::new();
    LOG.get_or_init(|| Mutex::new(VecDeque::with_capacity(2048)))
}

/// SystemMetrics (meta_orchestrator) derivadas del MitochondrialSystem vivo.
fn system_metrics_from_mito(mito: &MitochondrialSystem) -> SystemMetrics {
    let h = mito.health_metrics();
    SystemMetrics {
        efficiency: h.energy_efficiency,
        error_rate: (1.0 - h.error_neutralization_rate).clamp(0.0, 1.0),
        homeostasis: h.homeostasis_score,
        alert_count: mito.pending_apoptosis().len() as u32,
        timestamp: Utc::now(),
    }
}

/// Serie histórica REAL desde mito.history() (snapshots del feeder).
fn mito_history_points(days: usize) -> Vec<HistoricalDataPoint> {
    let cutoff = Utc::now() - chrono::Duration::days(days.max(1) as i64);
    mito_system()
        .lock()
        .map(|mito| {
            mito.history()
                .iter()
                .filter(|m| m.measured_at >= cutoff)
                .map(|m| HistoricalDataPoint {
                    timestamp: m.measured_at,
                    efficiency: m.energy_efficiency,
                    error_rate: (1.0 - m.error_neutralization_rate).clamp(0.0, 1.0),
                    homeostasis: m.homeostasis_score,
                })
                .collect()
        })
        .unwrap_or_default()
}

/// Alimenta el MitochondrialSystem con telemetría viva de los 3 orquestadores.
/// Cada `BYEBUT_BIO_SAMPLE_INTERVAL_SECS` (default 60s) computa deltas reales
/// y graba un evento en la cadena de transporte mitocondrial + checkpoint.
///
/// Mapping etapa → subsistema real:
/// - request_ingestion  ← SwarmOrchestrator (throughput/mensajes, errores, circuit breaker)
/// - auth_validation    ← SubagentOrchestrator (success_rate de tareas)
/// - business_logic     ← TickScheduler (frames completados vs deferred/overbudget)
/// - data_persistence   ← SubagentOrchestrator (latencia promedio)
/// - response_synthesis ← SwarmOrchestrator (agent_failures/fallback)
pub async fn run_biological_feeder(
    swarm: Arc<SwarmOrchestrator>,
    tick: Arc<TickScheduler>,
    subagents: Arc<SubagentOrchestrator>,
) {
    let interval_secs = env::var("BYEBUT_BIO_SAMPLE_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(60);
    if env::var("BYEBUT_BIO_FEEDER").unwrap_or_default() == "off" {
        tracing::info!("[BioFeeder] desactivado (BYEBUT_BIO_FEEDER=off)");
        return;
    }

    #[derive(Default, Clone, Copy)]
    struct Prev {
        messages: u64,
        errors: u64,
        decisions: u64,
        trips: u64,
        agent_failures: u64,
        fallback: u64,
        frames: u64,
        overbudget: u64,
        deferred: u64,
        tasks: usize,
        failed: usize,
    }

    let mut ticker = tokio::time::interval(std::time::Duration::from_secs(interval_secs));
    ticker.tick().await; // consume el tick inmediato
    let mut prev = Prev::default();
    let immune = immune_system().clone();

    loop {
        tokio::select! {
            _ = ticker.tick() => {}
            _ = crate::background::shutdown_notified() => break,
        }
        if crate::background::shutdown_requested() {
            break;
        }

        let s = swarm.get_metrics().await;
        let t = tick.get_metrics().await;
        let o = subagents.get_metrics().await;

        let cur = Prev {
            messages: s.total_messages_processed,
            errors: s.total_errors,
            decisions: s.total_decisions_made,
            trips: s.circuit_breaker_trips,
            agent_failures: s.agent_failures,
            fallback: s.fallback_used,
            frames: t.total_frames,
            overbudget: t.total_tasks_deferred + t.frames_with_overbudget,
            deferred: t.total_tasks_deferred,
            tasks: o.total_tasks_processed,
            failed: o.failed_tasks,
        };

        let d_msgs = cur.messages.saturating_sub(prev.messages);
        let d_errors = cur.errors.saturating_sub(prev.errors);
        let d_trips = cur.trips.saturating_sub(prev.trips);
        let d_agent_fail = cur.agent_failures.saturating_sub(prev.agent_failures);
        let d_fallback = cur.fallback.saturating_sub(prev.fallback);
        let d_frames = cur.frames.saturating_sub(prev.frames);
        let d_overbudget = cur.overbudget.saturating_sub(prev.overbudget);
        let d_tasks = cur.tasks.saturating_sub(prev.tasks);
        let _ = cur.deferred; // deferred ya está incluido en overbudget
        let d_failed = cur.failed.saturating_sub(prev.failed);

        // Eficiencias por etapa ∈ [0,1] derivadas de señales reales.
        let e_ingest = if d_msgs > 0 {
            (1.0 - (s.avg_latency_ms / 5000.0).min(0.9)).clamp(0.1, 1.0)
        } else {
            0.9 // idle: sin tráfico no hay desperdicio
        };
        let e_auth = if o.total_tasks_processed > 0 {
            o.success_rate.clamp(0.0, 1.0)
        } else {
            1.0
        };
        let e_business = if d_frames > 0 {
            (1.0 - (d_overbudget as f64 / d_frames.max(1) as f64)).clamp(0.0, 1.0)
        } else {
            1.0
        };
        let e_persist = 1.0 / (1.0 + (o.average_latency_ms / 1000.0).min(10.0));
        let e_synth = if cur.decisions > 0 {
            (1.0 - ((d_agent_fail + d_fallback) as f64 / (d_msgs.max(1) as f64))).clamp(0.0, 1.0)
        } else {
            1.0
        };

        let efficiencies = [e_ingest, e_auth, e_business, e_persist, e_synth];
        let input = 100.0_f64;
        let per_stage = input / efficiencies.len() as f64;
        let stage_outputs: Vec<f64> = efficiencies.iter().map(|e| e * per_stage).collect();
        let stage_leakage: Vec<f64> = efficiencies.iter().map(|e| (1.0 - e) * per_stage).collect();
        let stage_errors = vec![
            d_errors > 0 || d_trips > 0 || d_fallback > 0,
            d_failed > 0,
            d_overbudget > 0,
            false,
            d_agent_fail > 0,
        ];

        {
            let mut mito = mito_system().lock().unwrap_or_else(|e| e.into_inner());
            mito.process_event(input, &stage_outputs, &stage_leakage, &stage_errors);
            mito.checkpoint();
        }

        // Circuit breaker trips = amenaza real → el sistema inmune la aprende.
        if d_trips > 0 {
            let _ = immune
                .learn_threat_pattern(&crate::modules::biological::SecurityThreat {
                    threat_id: format!("swarm-trips-{}", Utc::now().timestamp()),
                    threat_type: ThreatType::AnomalyDetection,
                    severity: ThreatSeverity::High,
                    source: "swarm_circuit_breaker".to_string(),
                    detected_at: Utc::now(),
                    confidence: 0.9,
                    requires_immediate_action: true,
                })
                .await;
        }

        prev = cur;
    }
}

// === Audit Logging (Async, Non-Blocking) ===

/// Log a biological action asynchronously — ahora también persiste en el
/// audit log en memoria que sirve GET /audit-logs.
pub fn log_biological_action_async(action: &str, component: &str, details: serde_json::Value) {
    if !audit_logging_enabled() {
        return;
    }

    let entry = AuditLogEntry {
        timestamp: Utc::now(),
        action: action.to_string(),
        component: component.to_string(),
        details: details.clone(),
    };
    if let Ok(mut log) = audit_log().lock() {
        if log.len() >= 2048 {
            log.pop_front();
        }
        log.push_back(entry);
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
    /// true = métricas del MitochondrialSystem vivo (feeder/checkpoints).
    pub live: bool,
    /// Cantidad de snapshots históricos acumulados.
    pub samples: usize,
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
    /// Campos reales del Tentacle del OctopusBrain.
    pub active: bool,
    pub autonomy: f64,
    pub successes: u64,
    pub failures: u64,
    pub success_rate: f64,
    pub total_tasks: u64,
    pub neuron_count: u32,
    pub last_activity: String,
    // Legacy fields — no hay cola de tareas trackeada: ceros honestos.
    pub active_tasks: usize,
    pub queue_size: usize,
    pub avg_response_time_ms: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OctopusBrainStats {
    pub total_tasks_processed: u64,
    pub total_execution_time_ms: u64,
    pub avg_success_rate: f64,
    // Campos reales adicionales del OctopusBrain::stats().
    pub total_tentacles: usize,
    pub active_tentacles: usize,
    pub avg_autonomy: f64,
    pub history_entries: usize,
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

/// Mapea MitoHealthStatus del módulo a string snake_case para la API.
fn mito_status_str(status: crate::modules::biological::MitoHealthStatus) -> String {
    match status {
        crate::modules::biological::MitoHealthStatus::Optimal => "optimal",
        crate::modules::biological::MitoHealthStatus::Healthy => "healthy",
        crate::modules::biological::MitoHealthStatus::Degraded => "degraded",
        crate::modules::biological::MitoHealthStatus::Critical => "critical",
    }
    .to_string()
}

/// GET /api/biological/mitochondrial/health — métricas VIVAS del
/// MitochondrialSystem alimentado por el feeder (swarm/tick/subagents).
pub async fn get_mitochondrial_health() -> impl Responder {
    let (health_metrics, energy_gradient, stages, bottleneck, apoptosis_queue, degradation) = {
        let mito = mito_system().lock().unwrap_or_else(|e| e.into_inner());
        let hm = mito.health_metrics();
        let eg = mito.energy_gradient();
        let stages: Vec<StageHealth> = mito
            .stages()
            .iter()
            .map(|s| StageHealth {
                name: s.name.clone(),
                efficiency: s.efficiency(),
                error_rate: s.error_rate(),
                total_processed: s.total_processed,
                input_energy: s.input_energy,
                output_energy: s.output_energy,
                leakage: s.leakage,
            })
            .collect();
        let bottleneck = mito.bottleneck().map(|s| s.name.clone());
        let queue: Vec<ApoptosisDecision> = mito
            .pending_apoptosis()
            .iter()
            .map(|d| ApoptosisDecision {
                component: d.component.clone(),
                reason: d.reason.clone(),
                current_efficiency: d.current_efficiency,
                threshold: d.threshold,
                should_restart: d.should_restart,
                priority: d.priority,
                decided_at: d.decided_at.to_rfc3339(),
            })
            .collect();
        let degradation = mito.predict_degradation();
        (
            HealthMetrics {
                energy_efficiency: hm.energy_efficiency,
                error_neutralization_rate: hm.error_neutralization_rate,
                homeostasis_score: hm.homeostasis_score,
                debt_apoptosis_rate: hm.debt_apoptosis_rate,
                status: mito_status_str(hm.status),
                measured_at: hm.measured_at.to_rfc3339(),
            },
            EnergyGradient {
                potential: eg.potential,
                leakage: eg.leakage,
                efficiency: eg.efficiency,
                stages: eg.stages,
            },
            stages,
            bottleneck,
            queue,
            degradation,
        )
    };

    let samples = mito_system().lock().map(|m| m.history().len()).unwrap_or(0);

    HttpResponse::Ok().json(MitochondrialHealthResponse {
        health_metrics,
        energy_gradient,
        stages,
        bottleneck,
        apoptosis_queue,
        degradation_prediction: degradation,
        live: true,
        samples,
    })
}

pub async fn trigger_checkpoint(req: web::Json<CheckpointRequest>) -> impl Responder {
    // Alimentar el sistema vivo con el evento provisto por el caller.
    let pe = &req.process_event;
    {
        let mut mito = mito_system().lock().unwrap_or_else(|e| e.into_inner());
        mito.process_event(
            pe.input_energy,
            &pe.stage_outputs,
            &pe.stage_leakage,
            &pe.stage_errors,
        );
        mito.checkpoint();
    }

    let metrics = {
        let mito = mito_system().lock().unwrap_or_else(|e| e.into_inner());
        let hm = mito.health_metrics();
        HealthMetrics {
            energy_efficiency: hm.energy_efficiency,
            error_neutralization_rate: hm.error_neutralization_rate,
            homeostasis_score: hm.homeostasis_score,
            debt_apoptosis_rate: hm.debt_apoptosis_rate,
            status: mito_status_str(hm.status),
            measured_at: hm.measured_at.to_rfc3339(),
        }
    };

    let alerts = {
        // evaluate_thresholds espera el HealthMetrics del API (mismos campos).
        let api_metrics = metrics.clone();
        evaluate_thresholds(&api_metrics)
    };

    // Decisiones de apoptosis pendientes tras el checkpoint (reales).
    let new_apoptosis_decisions: Vec<ApoptosisDecision> = mito_system()
        .lock()
        .map(|mito| {
            mito.pending_apoptosis()
                .iter()
                .map(|d| ApoptosisDecision {
                    component: d.component.clone(),
                    reason: d.reason.clone(),
                    current_efficiency: d.current_efficiency,
                    threshold: d.threshold,
                    should_restart: d.should_restart,
                    priority: d.priority,
                    decided_at: d.decided_at.to_rfc3339(),
                })
                .collect()
        })
        .unwrap_or_default();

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
        )
        .await;

        for alert in &alerts_clone {
            let _ = insert_alert(alert).await;
        }
    });

    let response = CheckpointResponse {
        health_metrics: metrics,
        new_apoptosis_decisions,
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
            message: format!(
                "Energy efficiency {}% is below critical threshold",
                (metrics.energy_efficiency * 100.0) as i32
            ),
            component: "mitochondrial".to_string(),
            timestamp: Utc::now(),
        });
    }

    let error_rate = 1.0 - metrics.error_neutralization_rate;
    if error_rate > 0.05 {
        alerts.push(BiologicalAlert {
            alert_type: "CRITICAL".to_string(),
            message: format!(
                "Error rate {}% exceeds threshold",
                (error_rate * 100.0) as i32
            ),
            component: "mitochondrial".to_string(),
            timestamp: Utc::now(),
        });
    }

    if metrics.homeostasis_score < 0.80 {
        alerts.push(BiologicalAlert {
            alert_type: "WARNING".to_string(),
            message: format!(
                "Homeostasis score {}% below target",
                (metrics.homeostasis_score * 100.0) as i32
            ),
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

/// POST /api/biological/mitochondrial/apoptosis — encola una decisión de
/// apoptosis REAL sobre el stage mitocondrial que matchea `component`.
pub async fn execute_manual_apoptosis(req: web::Json<ManualApoptosisRequest>) -> impl Responder {
    let decision = {
        let mut mito = mito_system().lock().unwrap_or_else(|e| e.into_inner());
        match mito.request_apoptosis(&req.component, &req.reason) {
            Some(d) => d,
            None => {
                return HttpResponse::NotFound().json(serde_json::json!({
                    "error": format!("stage '{}' no existe en el pipeline mitocondrial", req.component),
                    "valid_stages": [
                        "request_ingestion", "auth_validation", "business_logic",
                        "data_persistence", "response_synthesis"
                    ]
                }));
            }
        }
    };

    let decision = ApoptosisDecision {
        should_restart: req.should_restart,
        ..ApoptosisDecision {
            component: decision.component,
            reason: decision.reason,
            current_efficiency: decision.current_efficiency,
            threshold: decision.threshold,
            should_restart: decision.should_restart,
            priority: decision.priority,
            decided_at: decision.decided_at.to_rfc3339(),
        }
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

/// GET /api/biological/octopus/status — estado real del OctopusBrain.
pub async fn get_octopus_status() -> impl Responder {
    let (tentacles, stats) = {
        let brain = octopus_brain().lock().unwrap_or_else(|e| e.into_inner());
        let tentacles: Vec<TentacleStatus> = brain
            .tentacles()
            .iter()
            .map(|t| TentacleStatus {
                id: t.id.clone(),
                category: serde_json::to_value(&t.specialization)
                    .ok()
                    .and_then(|v| v.as_str().map(|s| s.to_string()))
                    .unwrap_or_else(|| format!("{:?}", t.specialization)),
                active: t.active,
                autonomy: t.autonomy,
                successes: t.successes,
                failures: t.failures,
                success_rate: t.success_rate(),
                total_tasks: t.total_tasks(),
                neuron_count: t.neuron_count,
                last_activity: t.last_activity.to_rfc3339(),
                // legacy fields: no hay cola de tareas trackeada — ceros honestos
                active_tasks: 0,
                queue_size: 0,
                avg_response_time_ms: 0.0,
            })
            .collect();
        let st = brain.stats();
        (tentacles, st)
    };

    let last_decision = last_octopus_decision().lock().ok().and_then(|d| d.clone());

    HttpResponse::Ok().json(OctopusStatusResponse {
        tentacles,
        central_decision: last_decision.map(|d| serde_json::json!({ "last_routing_decision": d })),
        stats: OctopusBrainStats {
            total_tasks_processed: stats.total_tasks,
            total_execution_time_ms: 0, // el brain no trackea duraciones agregadas
            avg_success_rate: stats.overall_success_rate,
            total_tentacles: stats.total_tentacles,
            active_tentacles: stats.active_tentacles,
            avg_autonomy: stats.avg_autonomy,
            history_entries: stats.history_entries,
        },
    })
}

/// Mapea el string de categoría del request a TaskCategory real.
fn parse_task_category(raw: &str) -> Option<TaskCategory> {
    match raw
        .trim()
        .to_ascii_lowercase()
        .replace(['-', ' '], "_")
        .as_str()
    {
        "code_generation" | "codegen" | "code" => Some(TaskCategory::CodeGeneration),
        "debugging" | "debug" => Some(TaskCategory::Debugging),
        "web_browsing" | "web" | "browsing" => Some(TaskCategory::WebBrowsing),
        "file_system" | "filesystem" | "files" | "fs" => Some(TaskCategory::FileSystem),
        "git_operations" | "git" => Some(TaskCategory::GitOperations),
        "command_execution" | "command" | "commands" | "cmd" => {
            Some(TaskCategory::CommandExecution)
        }
        "pattern_mining" | "patterns" | "mining" => Some(TaskCategory::PatternMining),
        "context_tracking" | "context" => Some(TaskCategory::ContextTracking),
        _ => None,
    }
}

/// POST /api/biological/octopus/distribute — routing REAL via OctopusBrain.
/// No ejecuta la tarea (no hay executor bound): devuelve la decisión de
/// routing honesta — `executed: false`.
pub async fn distribute_octopus_task(req: web::Json<OctopusDistributeRequest>) -> impl Responder {
    let category = match parse_task_category(&req.task.category) {
        Some(c) => c,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("categoría desconocida: '{}'", req.task.category),
                "valid_categories": [
                    "code_generation", "debugging", "web_browsing", "file_system",
                    "git_operations", "command_execution", "pattern_mining", "context_tracking"
                ]
            }))
        }
    };

    let task = OctopusTask {
        task_id: if req.task.task_id.is_empty() {
            uuid::Uuid::new_v4().to_string()
        } else {
            req.task.task_id.clone()
        },
        category,
        description: req
            .task
            .payload
            .get("description")
            .and_then(|d| d.as_str())
            .unwrap_or("")
            .to_string(),
        payload: req.task.payload.to_string(),
        urgency: (req.task.priority.min(10) as f64) / 10.0,
        submitted_at: Utc::now(),
    };

    let (tentacle_idx, decision) = {
        let brain = octopus_brain().lock().unwrap_or_else(|e| e.into_inner());
        brain.route_task(&task)
    };

    let (tentacle_id, decision_str) = {
        let brain = octopus_brain().lock().unwrap_or_else(|e| e.into_inner());
        let t = brain.tentacles().get(tentacle_idx);
        (
            t.map(|t| t.id.clone()).unwrap_or_default(),
            serde_json::to_value(decision)
                .ok()
                .and_then(|v| v.as_str().map(|s| s.to_string()))
                .unwrap_or_else(|| format!("{:?}", decision)),
        )
    };

    if let Ok(mut last) = last_octopus_decision().lock() {
        *last = Some(decision_str.clone());
    }

    log_biological_action_async(
        "octopus_task_routed",
        "octopus_brain",
        serde_json::json!({
            "task_id": task.task_id,
            "category": format!("{:?}", category),
            "tentacle": tentacle_id,
            "decision": decision_str,
        }),
    );

    HttpResponse::Ok().json(OctopusDistributeResponse {
        assigned_tentacle: tentacle_id.clone(),
        outcome: serde_json::json!({
            "tentacle_id": tentacle_id,
            "task_id": task.task_id,
            "category": format!("{:?}", category),
            "decision": decision_str,
            "routed": true,
            "executed": false,
            "note": "routing decision only — no tentacle executor bound"
        }),
    })
}

/// GET /api/biological/shark/status — estado real del SharkImmuneSystem.
pub async fn get_shark_status() -> impl Responder {
    let (antibody_count, custom_antibodies) = {
        let shark = shark_system().lock().unwrap_or_else(|e| e.into_inner());
        let antibodies: Vec<DebtAntibody> = shark
            .antibodies()
            .iter()
            .map(|ab| DebtAntibody {
                name: ab.name.clone(),
                description: ab.description.clone(),
                pattern: ab.pattern.clone(),
                severity: serde_json::to_value(&ab.severity)
                    .ok()
                    .and_then(|v| v.as_str().map(|s| s.to_string()))
                    .unwrap_or_else(|| format!("{:?}", ab.severity)),
                energy_cost: ab.energy_cost as f64,
                file_extensions: ab.file_extensions.clone(),
            })
            .collect();
        (shark.antibody_count(), antibodies)
    };

    let (last_scan, last_scan_results) = last_shark_scan()
        .lock()
        .map(|l| {
            (
                l.as_ref()
                    .map(|v| v["timestamp"].as_str().unwrap_or("").to_string()),
                l.clone(),
            )
        })
        .unwrap_or((None, None));

    HttpResponse::Ok().json(SharkStatusResponse {
        antibody_count,
        last_scan,
        last_scan_results,
        custom_antibodies,
    })
}

/// Corre un scan REAL del SharkImmuneSystem sobre un directorio.
/// spawn_blocking: el walk + regex sobre el repo puede tardar segundos.
async fn run_shark_scan(target_path: &str) -> Result<serde_json::Value, String> {
    let path = target_path.to_string();
    tokio::task::spawn_blocking(move || {
        let shark = shark_system().lock().unwrap_or_else(|e| e.into_inner());
        let report = shark.scan_directory(&path);
        serde_json::to_value(&report).map_err(|e| format!("serialize error: {}", e))
    })
    .await
    .map_err(|e| format!("scan task failed: {}", e))?
}

pub async fn trigger_shark_scan(req: web::Json<SharkScanRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    match run_shark_scan(&req.target_path).await {
        Ok(mut report) => {
            // Filtrar responses por file_extensions si el caller las pidió.
            if !req.file_extensions.is_empty() {
                if let Some(responses) = report.get_mut("responses").and_then(|r| r.as_array_mut())
                {
                    let wanted: Vec<String> = req
                        .file_extensions
                        .iter()
                        .map(|e| e.trim_start_matches('.').to_lowercase())
                        .collect();
                    responses.retain(|r| {
                        r.get("file_path")
                            .and_then(|p| p.as_str())
                            .and_then(|p| p.rsplit('.').next())
                            .map(|ext| wanted.iter().any(|w| w == &ext.to_lowercase()))
                            .unwrap_or(false)
                    });
                    report["extension_filter"] = serde_json::json!(req.file_extensions);
                }
            }
            if let Ok(mut last) = last_shark_scan().lock() {
                *last = Some(report.clone());
            }
            log_biological_action_async(
                "shark_scan_completed",
                "shark_immune",
                serde_json::json!({"target_path": &req.target_path}),
            );
            HttpResponse::Ok().json(SharkScanResponse {
                scan_report: report,
                execution_time_ms: start.elapsed().as_millis() as u64,
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "scan_failed",
            "message": e,
            "target_path": req.target_path,
        })),
    }
}

/// GET /api/biological/immune/status — estado real del BiologicalImmuneSystem
/// (amenazas activas + memoria de patrones aprendidos).
pub async fn get_immune_status() -> impl Responder {
    log_biological_action_async(
        "immune_status_check",
        "immune_system",
        serde_json::json!({}),
    );

    let immune = immune_system().clone();
    let state = immune.get_state().await;
    let threats = immune.get_active_threats().await;
    let memory = immune.get_memory_cells().await;

    // Capas de defensa mapeadas a los subsistemas biológicos REALES que
    // aportan datos: immune system (amenazas), shark (antibodies/last scan),
    // mitochondria (apoptosis queue).
    let shark_antibodies = shark_system()
        .lock()
        .map(|s| s.antibody_count())
        .unwrap_or(0);
    let shark_responses = last_shark_scan()
        .lock()
        .ok()
        .and_then(|l| {
            l.as_ref()
                .and_then(|v| v["responses"].as_array().map(|a| a.len()))
        })
        .unwrap_or(0);
    let mito_apoptosis = mito_system()
        .lock()
        .map(|m| m.pending_apoptosis().len())
        .unwrap_or(0);

    let defense_layers = vec![
        DefenseLayer {
            layer_name: "Adaptive Immunity (BiologicalImmuneSystem)".to_string(),
            active: true,
            threats_detected: state.active_threats as u64 + threats.len() as u64,
            threats_neutralized: state.memory_cells_count as u64,
            last_activity: state.last_scan.to_rfc3339(),
        },
        DefenseLayer {
            layer_name: "Antibody Layer (SharkIgNAR)".to_string(),
            active: shark_antibodies > 0,
            threats_detected: shark_responses as u64,
            threats_neutralized: 0, // el scan reporta, no remedia
            last_activity: last_shark_scan()
                .lock()
                .ok()
                .and_then(|l| {
                    l.as_ref()
                        .and_then(|v| v["timestamp"].as_str().map(|s| s.to_string()))
                })
                .unwrap_or_else(|| "never".to_string()),
        },
        DefenseLayer {
            layer_name: "Apoptosis Layer (MitochondrialSystem)".to_string(),
            active: true,
            threats_detected: mito_apoptosis as u64,
            threats_neutralized: 0,
            last_activity: mito_system()
                .lock()
                .ok()
                .and_then(|m| m.history().back().map(|h| h.measured_at.to_rfc3339()))
                .unwrap_or_else(|| "never".to_string()),
        },
    ];

    let threat_memory: Vec<serde_json::Value> = memory
        .iter()
        .map(|m| serde_json::to_value(m).unwrap_or(serde_json::Value::Null))
        .collect();

    let overall_status = match state.system_health {
        h if h >= 0.8 => "Active",
        h if h >= 0.5 => "Degraded",
        _ => "Critical",
    }
    .to_string();

    HttpResponse::Ok().json(ImmuneStatusResponse {
        defense_layers,
        threat_memory,
        overall_status,
    })
}

/// POST /api/biological/shark/scan-enhanced — mismo scan real que
/// /shark/scan; el sufijo "enhanced" queda por compatibilidad de ruta.
pub async fn trigger_shark_scan_enhanced(req: web::Json<SharkScanRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    log_biological_action_async(
        "shark_scan_triggered",
        "shark_immune",
        serde_json::json!({
            "target_path": &req.target_path,
            "file_extensions": &req.file_extensions,
            "enhanced": true,
        }),
    );

    match run_shark_scan(&req.target_path).await {
        Ok(mut report) => {
            if !req.file_extensions.is_empty() {
                if let Some(responses) = report.get_mut("responses").and_then(|r| r.as_array_mut())
                {
                    let wanted: Vec<String> = req
                        .file_extensions
                        .iter()
                        .map(|e| e.trim_start_matches('.').to_lowercase())
                        .collect();
                    responses.retain(|r| {
                        r.get("file_path")
                            .and_then(|p| p.as_str())
                            .and_then(|p| p.rsplit('.').next())
                            .map(|ext| wanted.iter().any(|w| w == &ext.to_lowercase()))
                            .unwrap_or(false)
                    });
                    report["extension_filter"] = serde_json::json!(req.file_extensions);
                }
            }
            if let Ok(mut last) = last_shark_scan().lock() {
                *last = Some(report.clone());
            }
            HttpResponse::Ok().json(SharkScanResponse {
                scan_report: report,
                execution_time_ms: start.elapsed().as_millis() as u64,
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": "scan_failed",
            "message": e,
            "target_path": req.target_path,
        })),
    }
}

// === WebSocket Handler (Feature Flag: ENABLE_WEBSOCKET) ===

/// WebSocket endpoint for real-time biological updates
/// Disabled by default; enable with ENABLE_WEBSOCKET=true
pub async fn biological_ws_handler() -> impl Responder {
    if !websocket_enabled() {
        return HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "WebSocket disabled",
            "fallback": "polling",
            "enable_via": "ENABLE_WEBSOCKET=true"
        }));
    }

    // ✅ FIX 2: Return proper HTTP error instead of 501
    // This tells the client that WebSocket upgrade is not available
    // The client can detect this and fall back to polling
    HttpResponse::build(actix_web::http::StatusCode::UPGRADE_REQUIRED).json(serde_json::json!({
        "error": "WebSocket handler not implemented",
        "status": "Not Implemented",
        "code": 426,
        "fallback": "polling available",
        "message": "WebSocket streaming requires actix-web-actors integration"
    }))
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
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Audit logging disabled",
            "enable_via": "ENABLE_AUDIT=true"
        }));
    }

    // Audit log real en memoria (efímero — se pierde en restart; entries
    // recientes siempre disponibles vía log_biological_action_async).
    let (logs, total) = {
        let log = audit_log().lock().unwrap_or_else(|e| e.into_inner());
        let total = log.len();
        let entries: Vec<AuditLogEntry> = log
            .iter()
            .rev() // más recientes primero
            .skip(query.offset)
            .take(query.limit.max(1).min(500))
            .cloned()
            .collect();
        (entries, total)
    };

    HttpResponse::Ok().json(serde_json::json!({
        "logs": logs,
        "total": total,
        "limit": query.limit,
        "offset": query.offset,
        "persistent": false,
        "note": "in-memory audit log (ephemeral) — últimas 2048 acciones"
    }))
}

// === Rate Limiting Info Handler ===

pub async fn get_rate_limit_status() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "apoptosis_rate_limit": "5 per minute",
        "circuit_breaker": "10 failures → 5 min block",
        "status": "active"
    }))
}

// === Phase 4 Handlers: Historical & Trending ===

/// GET /api/biological/metrics/history?days=90&group_by=hour
pub async fn get_metrics_history(query: web::Query<HistoryQuery>) -> impl Responder {
    let days = query.days.unwrap_or(90).min(90);
    let group_by = query.group_by.clone().unwrap_or_else(|| "hour".to_string());

    // Datos REALES del MitochondrialSystem (snapshots del feeder/checkpoints).
    let data = mito_history_points(days);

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

    // Datos REALES del MitochondrialSystem.
    let data = mito_history_points(days);

    if data.len() < 2 {
        return HttpResponse::Ok().json(serde_json::json!({
            "trending": null,
            "samples": data.len(),
            "note": "se necesitan >= 2 snapshots del feeder para trending (activo cada BYEBUT_BIO_SAMPLE_INTERVAL_SECS)"
        }));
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

    // Datos REALES del MitochondrialSystem.
    let data = mito_history_points(days);

    let export_data = match req.format.as_str() {
        "csv" => {
            let csv = HistoricalMetricsAnalyzer::export_to_csv(&data);
            return HttpResponse::Ok().content_type("text/csv").body(csv);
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

    // Datos REALES del MitochondrialSystem.
    let data = mito_history_points(days);

    if data.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "sin historial — el feeder mitocondrial aún no acumuló snapshots",
            "samples": 0
        }));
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
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e,
            "min_required_days": 30
        })),
    }
}

/// GET /api/biological/predict/recovery
pub async fn predict_recovery(query: web::Query<PredictionQuery>) -> impl Responder {
    if !predictions_enabled() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Predictions disabled",
            "enable_via": "ENABLE_PREDICTIONS=true"
        }));
    }

    // Datos REALES: últimos snapshots del MitochondrialSystem.
    let data = mito_history_points(query.days.unwrap_or(90).min(90));

    if data.len() < 2 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "historial insuficiente para estimar trayectoria de recovery",
            "samples": data.len()
        }));
    }

    match PredictionEngine::estimate_recovery_trajectory(&data) {
        Ok(traj) => HttpResponse::Ok().json(RecoveryEstimate {
            current_efficiency: traj.current_efficiency,
            degradation_rate: traj.degradation_rate,
            estimated_hours: traj.estimated_recovery_hours,
            recovery_trajectory: traj.recovery_trajectory,
            confidence: 0.5, // confianza honesta: depende de muestras reales acumuladas
            based_on_samples: data.len(),
        }),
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

/// GET /api/biological/policies — políticas reales del store en memoria.
pub async fn list_policies(query: web::Query<ListPoliciesQuery>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }

    let tenant = query
        .tenant_id
        .as_deref()
        .and_then(|t| uuid::Uuid::parse_str(t).ok());

    let policies: Vec<RecoveryPolicy> = policy_store()
        .lock()
        .map(|store| {
            store
                .values()
                .filter(|p| query.enabled.map(|e| p.enabled == e).unwrap_or(true))
                .filter(|p| tenant.map(|t| p.tenant_id == Some(t)).unwrap_or(true))
                .cloned()
                .collect()
        })
        .unwrap_or_default();

    let total = policies.len();
    HttpResponse::Ok().json(ListPoliciesResponse { policies, total })
}

/// POST /api/biological/policies — crea y persiste la política en el store.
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

    let trigger_condition: TriggerCondition =
        serde_json::from_value(req.trigger_condition.clone()).unwrap_or_default();
    let action_sequence: Vec<RecoveryAction> =
        serde_json::from_value(req.action_sequence.clone()).unwrap_or_default();

    let policy = RecoveryPolicy {
        id: uuid::Uuid::new_v4(),
        user_id: uuid::Uuid::nil(), // sin JWT en este sidecar — nil = global
        tenant_id: None,
        name: req.name.clone(),
        description: req.description.clone(),
        trigger_condition,
        action_sequence,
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

    if let Ok(mut store) = policy_store().lock() {
        store.insert(policy.id, policy.clone());
    }

    log_biological_action_async(
        "policy_created",
        "recovery_orchestrator",
        serde_json::json!({"policy_id": policy.id, "name": &req.name}),
    );

    HttpResponse::Created().json(policy)
}

fn policy_id_from(path: &str) -> Option<uuid::Uuid> {
    uuid::Uuid::parse_str(path).ok()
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

    let policy = policy_id_from(&policy_id)
        .and_then(|id| policy_store().lock().ok().and_then(|s| s.get(&id).cloned()));

    match policy {
        Some(p) => HttpResponse::Ok().json(p),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Policy not found",
            "policy_id": policy_id
        })),
    }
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
    let Some(id) = policy_id_from(&policy_id) else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "policy_id inválido"
        }));
    };

    let updated = policy_store().lock().ok().and_then(|mut store| {
        store.get_mut(&id).map(|p| {
            if let Some(n) = &req.name {
                p.name = n.clone();
            }
            if let Some(d) = &req.description {
                p.description = Some(d.clone());
            }
            if let Some(e) = req.enabled {
                p.enabled = e;
            }
            if let Some(pr) = req.priority {
                p.priority = pr;
            }
            if let Some(sm) = req.safe_mode {
                p.safe_mode = sm;
            }
            p.updated_at = chrono::Utc::now();
            p.clone()
        })
    });

    match updated {
        Some(p) => {
            log_biological_action_async(
                "policy_updated",
                "recovery_orchestrator",
                serde_json::json!({"policy_id": policy_id}),
            );
            HttpResponse::Ok().json(p)
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Policy not found",
            "policy_id": policy_id
        })),
    }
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
    let removed = policy_id_from(&policy_id)
        .and_then(|id| policy_store().lock().ok().and_then(|mut s| s.remove(&id)))
        .is_some();

    if !removed {
        return HttpResponse::NotFound().json(serde_json::json!({
            "error": "Policy not found",
            "policy_id": policy_id
        }));
    }

    log_biological_action_async(
        "policy_deleted",
        "recovery_orchestrator",
        serde_json::json!({"policy_id": policy_id}),
    );

    HttpResponse::NoContent().finish()
}

/// Métricas actuales del sistema derivadas del MitochondrialSystem vivo.
fn current_system_metrics() -> SystemMetrics {
    mito_system()
        .lock()
        .map(|m| system_metrics_from_mito(&m))
        .unwrap_or_else(|_| SystemMetrics {
            efficiency: 0.0,
            error_rate: 1.0,
            homeostasis: 0.0,
            alert_count: u32::MAX,
            timestamp: Utc::now(),
        })
}

/// GET /api/biological/policies/:id/simulate — simulación REAL con métricas vivas.
pub async fn simulate_policy(path: web::Path<String>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }

    let policy_id = path.into_inner();
    let policy = policy_id_from(&policy_id)
        .and_then(|id| policy_store().lock().ok().and_then(|s| s.get(&id).cloned()));

    match policy {
        Some(p) => {
            let metrics = current_system_metrics();
            HttpResponse::Ok().json(RecoveryOrchestrator::simulate_policy(&p, &metrics))
        }
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "Policy not found",
            "policy_id": policy_id
        })),
    }
}

/// POST /api/biological/policies/:id/execute — ejecución REAL del
/// RecoveryOrchestrator con métricas mitocondriales vivas.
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

    let policy_id = path.into_inner();
    let policy = policy_id_from(&policy_id)
        .and_then(|id| policy_store().lock().ok().and_then(|s| s.get(&id).cloned()));

    let Some(policy) = policy else {
        return HttpResponse::NotFound().json(serde_json::json!({
            "error": "Policy not found",
            "policy_id": policy_id
        }));
    };

    let dry_run = req.dry_run.unwrap_or(true);
    let metrics = current_system_metrics();

    let execution = RecoveryOrchestrator::execute_policy(&policy, Some(&metrics), dry_run).await;

    // Registrar ejecución real en el store para GET /executions.
    if let Ok(mut store) = execution_store().lock() {
        store.push(execution.clone());
        if store.len() > 500 {
            let drain = store.len() - 500;
            store.drain(..drain);
        }
    }

    // Actualizar contadores de la política.
    if let Ok(mut store) = policy_store().lock() {
        if let Some(p) = store.get_mut(&policy.id) {
            p.last_execution_at = Some(chrono::Utc::now());
            p.last_evaluation_at = Some(chrono::Utc::now());
            p.execution_count_today += 1;
            p.updated_at = chrono::Utc::now();
        }
    }

    log_biological_action_async(
        if dry_run {
            "policy_simulated"
        } else {
            "policy_executed"
        },
        "recovery_orchestrator",
        serde_json::json!({
            "execution_id": execution.execution_id,
            "policy_id": policy.id,
            "status": &execution.status,
            "dry_run": dry_run,
        }),
    );

    if dry_run {
        HttpResponse::Ok().json(execution)
    } else {
        HttpResponse::Accepted().json(execution)
    }
}

/// GET /api/biological/policies/:id/executions — historial REAL de ejecuciones.
pub async fn get_policy_executions(path: web::Path<String>) -> impl Responder {
    if !auto_recovery_enabled() {
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "Auto-recovery disabled",
            "enable_via": "ENABLE_AUTO_RECOVERY=true"
        }));
    }

    let policy_id = path.into_inner();
    let Some(id) = policy_id_from(&policy_id) else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "policy_id inválido"
        }));
    };

    let executions: Vec<ExecutionResult> = execution_store()
        .lock()
        .map(|store| {
            store
                .iter()
                .filter(|e| e.policy_id == id)
                .rev()
                .cloned()
                .collect()
        })
        .unwrap_or_default();

    let total = executions.len();
    HttpResponse::Ok().json(serde_json::json!({
        "executions": executions,
        "total": total
    }))
}

// === Route Configuration ===

pub fn configure(cfg: &mut web::ServiceConfig) {
    // NOTE: mounted inside the parent `/api` scope in main.rs — prefix must
    // stay relative so the final path is `/api/biological/*` (consumed by
    // server/routes/biological_healing.ts and the landing WS hook).
    cfg.service(
        web::scope("/biological")
            // Mitochondrial endpoints
            .route(
                "/mitochondrial/health",
                web::get().to(get_mitochondrial_health),
            )
            .route(
                "/mitochondrial/checkpoint",
                web::post().to(trigger_checkpoint),
            )
            .route(
                "/mitochondrial/apoptosis",
                web::post().to(execute_manual_apoptosis),
            )
            // Octopus endpoints
            .route("/octopus/status", web::get().to(get_octopus_status))
            .route(
                "/octopus/distribute",
                web::post().to(distribute_octopus_task),
            )
            // Shark endpoints
            .route("/shark/status", web::get().to(get_shark_status))
            .route("/shark/scan", web::post().to(trigger_shark_scan))
            .route(
                "/shark/scan-enhanced",
                web::post().to(trigger_shark_scan_enhanced),
            )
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
            .route(
                "/policies/{id}/executions",
                web::get().to(get_policy_executions),
            ),
    );
}
