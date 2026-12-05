//! Quantum Swarm Copilot API
//!
//! Exposes the biological systems (Swarm Consensus, Shark Immune, Mitochondrial)
//! and Multiverse Router through REST endpoints for IDE integration.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::modules::biological::mitochondrial::{
    EnergyGradient, MitochondrialSystem, SystemHealthMetrics,
};
use crate::modules::biological::shark_immune::{ScanReport, SharkImmuneSystem};
use crate::modules::biological::swarm_consensus::{ConsensusResult, SwarmConsensusEngine};
use crate::modules::multiverse_router::{MultiverseRouter, RealityBranch};
use crate::modules::quantum_speculative_engine::{
    ChangeType, CrossVerticalSimulation, Dimension, MultiDimensionalSelection, PerformanceImpact,
    PhaseResonance, ResonanceFrequency, SelectionCriteria, SimulationResult, TimelineBranching,
    VerticalSimulation, ZeroCopyTransitions,
};
use std::sync::Mutex;

// ─── State ─────────────────────────────────────────────────────────────────

/// Shared state for the Quantum Swarm Copilot API
pub struct QuantumSwarmState {
    pub multiverse: Arc<MultiverseRouter>,
    /// Engine especulativo real — stores persistidos en
    /// `data/speculative/state.json` (env `BYEBUT_SPECULATIVE_STATE_PATH`).
    pub speculative_sim: Mutex<CrossVerticalSimulation>,
    pub speculative_timelines: Mutex<TimelineBranching>,
    pub speculative_selection: Mutex<MultiDimensionalSelection>,
    pub speculative_transitions: Mutex<ZeroCopyTransitions>,
    pub speculative_resonance: Mutex<PhaseResonance>,
}

/// Snapshot serializable de los 5 subsistemas del engine especulativo.
#[derive(Debug, Serialize, Deserialize)]
struct SpeculativeSnapshot {
    sim: CrossVerticalSimulation,
    timelines: TimelineBranching,
    selection: MultiDimensionalSelection,
    transitions: ZeroCopyTransitions,
    resonance: PhaseResonance,
}

fn speculative_state_path() -> std::path::PathBuf {
    std::env::var("BYEBUT_SPECULATIVE_STATE_PATH")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| {
            std::path::PathBuf::from("data")
                .join("speculative")
                .join("state.json")
        })
}

/// Persiste los 5 subsistemas a disco (write tmp + rename). Best-effort:
/// si falla loguea y sigue — el estado en memoria no se pierde.
fn persist_speculative(state: &QuantumSwarmState) {
    let snapshot = SpeculativeSnapshot {
        sim: state
            .speculative_sim
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| CrossVerticalSimulation::new()),
        timelines: state
            .speculative_timelines
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| TimelineBranching::new()),
        selection: state
            .speculative_selection
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| MultiDimensionalSelection::new()),
        transitions: state
            .speculative_transitions
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| ZeroCopyTransitions::new()),
        resonance: state
            .speculative_resonance
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| PhaseResonance::new()),
    };
    let path = speculative_state_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let tmp = path.with_extension("json.tmp");
    match serde_json::to_vec(&snapshot)
        .map_err(|e| e.to_string())
        .and_then(|bytes| std::fs::write(&tmp, bytes).map_err(|e| e.to_string()))
        .and_then(|_| std::fs::rename(&tmp, &path).map_err(|e| e.to_string()))
    {
        Ok(()) => {}
        Err(e) => tracing::warn!("speculative state persist failed: {}", e),
    }
}

impl QuantumSwarmState {
    /// Estado fresco o restaurado desde disco si existe snapshot previo.
    pub fn load() -> Self {
        let mut state = Self::default();
        let path = speculative_state_path();
        if let Ok(bytes) = std::fs::read(&path) {
            match serde_json::from_slice::<SpeculativeSnapshot>(&bytes) {
                Ok(snap) => {
                    if let Ok(mut g) = state.speculative_sim.lock() {
                        *g = snap.sim;
                    }
                    if let Ok(mut g) = state.speculative_timelines.lock() {
                        *g = snap.timelines;
                    }
                    if let Ok(mut g) = state.speculative_selection.lock() {
                        *g = snap.selection;
                    }
                    if let Ok(mut g) = state.speculative_transitions.lock() {
                        *g = snap.transitions;
                    }
                    if let Ok(mut g) = state.speculative_resonance.lock() {
                        *g = snap.resonance;
                    }
                    tracing::info!("speculative engine state restored from {:?}", path);
                }
                Err(e) => tracing::warn!(
                    "speculative state corrupt at {:?}: {} — starting fresh",
                    path,
                    e
                ),
            }
        }
        state
    }
}

impl Default for QuantumSwarmState {
    fn default() -> Self {
        Self {
            multiverse: Arc::new(MultiverseRouter::new()),
            speculative_sim: Mutex::new(CrossVerticalSimulation::new()),
            speculative_timelines: Mutex::new(TimelineBranching::new()),
            speculative_selection: Mutex::new(MultiDimensionalSelection::new()),
            speculative_transitions: Mutex::new(ZeroCopyTransitions::new()),
            speculative_resonance: Mutex::new(PhaseResonance::new()),
        }
    }
}

// ─── Request/Response Types ────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct SwarmDiscoverRequest {
    pub codebase_root: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SwarmDiscoverResponse {
    pub consensus_result: ConsensusResult,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SharkScanRequest {
    pub target_path: String,
    pub file_extensions: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SharkScanResponse {
    pub scan_report: ScanReport,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MultiverseForkRequest {
    pub parent_id: Option<String>,
    pub branch_name: String,
    pub resonance_features: Option<Vec<f64>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MultiverseForkResponse {
    pub branch: RealityBranch,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MultiverseCollapseRequest {
    pub candidate_branch_ids: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MultiverseCollapseResponse {
    pub winner: RealityBranch,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MitochondrialHealthResponse {
    pub health_metrics: SystemHealthMetrics,
    pub energy_gradient: EnergyGradient,
    pub apoptosis_queue: Vec<serde_json::Value>,
    pub bottleneck: Option<String>,
}

// ─── Handlers ──────────────────────────────────────────────────────────────

/// POST /v1/quantum/swarm/discover
/// Execute Swarm Consensus Engine to discover tech stack
pub async fn discover_swarm(req: web::Json<SwarmDiscoverRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    let engine = SwarmConsensusEngine::new();
    let result = engine.discover(&req.codebase_root).await;

    let execution_time = start.elapsed().as_millis() as u64;

    HttpResponse::Ok().json(SwarmDiscoverResponse {
        consensus_result: result,
        execution_time_ms: execution_time,
    })
}

/// POST /v1/quantum/shark/scan
/// Execute Shark Immune System scan for technical debt
pub async fn scan_shark(req: web::Json<SharkScanRequest>) -> impl Responder {
    let start = std::time::Instant::now();

    let immune = SharkImmuneSystem::new();
    let report = immune.scan_directory(&req.target_path);

    let execution_time = start.elapsed().as_millis() as u64;

    HttpResponse::Ok().json(SharkScanResponse {
        scan_report: report,
        execution_time_ms: execution_time,
    })
}

/// POST /v1/quantum/multiverse/fork
/// Create a speculative reality branch
pub async fn fork_multiverse(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<MultiverseForkRequest>,
) -> impl Responder {
    let start = std::time::Instant::now();

    let parent = req.parent_id.as_deref().unwrap_or("prime-c137");
    let features = req
        .resonance_features
        .clone()
        .unwrap_or_else(|| vec![0.5, 0.5, 0.5]);

    match data
        .multiverse
        .fork_reality(parent, &req.branch_name, features)
        .await
    {
        Ok(branch) => {
            let execution_time = start.elapsed().as_millis() as u64;
            HttpResponse::Ok().json(MultiverseForkResponse {
                branch,
                execution_time_ms: execution_time,
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "FORK_FAILED",
            "message": e,
        })),
    }
}

/// POST /v1/quantum/multiverse/collapse
/// Collapse wave function and select best reality
pub async fn collapse_multiverse(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<MultiverseCollapseRequest>,
) -> impl Responder {
    let start = std::time::Instant::now();

    match data
        .multiverse
        .collapse_wave_function(&req.candidate_branch_ids)
        .await
    {
        Ok(winner) => {
            let execution_time = start.elapsed().as_millis() as u64;
            HttpResponse::Ok().json(MultiverseCollapseResponse {
                winner,
                execution_time_ms: execution_time,
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "COLLAPSE_FAILED",
            "message": e,
        })),
    }
}

/// GET /v1/quantum/mitochondrial/health
/// Get system health metrics from Mitochondrial System
pub async fn get_mitochondrial_health() -> impl Responder {
    // Singleton compartido con /api/biological/* — antes se creaba una
    // instancia fresca por request y siempre devolvía métricas iniciales.
    let (health, gradient, bottleneck, apoptosis_queue) = {
        let mito = crate::api::biological_healing::mito_system()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let bottleneck = mito
            .stages()
            .iter()
            .filter(|s| s.total_processed > 0)
            .min_by(|a, b| {
                a.efficiency()
                    .partial_cmp(&b.efficiency())
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|s| s.name.clone());
        let apoptosis_queue: Vec<serde_json::Value> = mito
            .pending_apoptosis()
            .iter()
            .map(|d| serde_json::to_value(d).unwrap_or(serde_json::Value::Null))
            .collect();
        (
            mito.health_metrics(),
            mito.energy_gradient(),
            bottleneck,
            apoptosis_queue,
        )
    };

    HttpResponse::Ok().json(MitochondrialHealthResponse {
        health_metrics: health,
        energy_gradient: gradient,
        apoptosis_queue,
        bottleneck,
    })
}

// ─── Route Configuration ───────────────────────────────────────────────────

// ─── Speculative Engine (byebut-lab) ────────────────────────────────────────
// Wireado 2026-11-13: el engine existía en byebut-lab sin exposición HTTP.
// Estado in-memory en QuantumSwarmState (se pierde en restart — honesto).

#[derive(Debug, Deserialize)]
pub struct SpeculativeSimulationRequest {
    #[serde(default)]
    pub verticals: Vec<String>,
    #[serde(default, alias = "changeDescription")]
    pub change_description: Option<String>,
    #[serde(default)]
    pub baseline_state: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SpeculativeBranchRequest {
    #[serde(default, alias = "changeDescription")]
    pub change_description: Option<String>,
    #[serde(default)]
    pub parent_timeline: Option<String>,
}

/// POST /v1/quantum/speculative/simulation — simula el cambio descrito
/// sobre cada vertical pedida. Métricas deterministas derivadas del
/// contenido (hash) — el engine es bookkeeping in-memory, no predictor.
pub async fn speculative_simulation(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<SpeculativeSimulationRequest>,
) -> impl Responder {
    let desc = req
        .change_description
        .clone()
        .unwrap_or_else(|| "unspecified change".to_string());
    let verticals = if req.verticals.is_empty() {
        vec!["platform".to_string()]
    } else {
        req.verticals.clone()
    };

    let mut sim = match data.speculative_sim.lock() {
        Ok(g) => g,
        Err(_) => {
            return HttpResponse::InternalServerError()
                .json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    };

    let start = std::time::Instant::now();
    let mut created = Vec::new();
    let mut impacts = Vec::new();
    for vertical in &verticals {
        let sim_id = format!("sim-{}-{}", vertical, start.elapsed().as_nanos());
        // Métricas deterministas: hash FNV del contenido → impacto estable
        // para la misma entrada (reproducible, no aleatorio).
        let mut h: u64 = 0xcbf29ce484222325;
        for b in format!("{}:{}", vertical, desc).bytes() {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        let perf = PerformanceImpact {
            latency_change_ms: (h % 200) as i64 - 100,
            throughput_change_pct: ((h >> 8) % 400) as f64 / 10.0 - 20.0,
            memory_change_mb: ((h >> 16) % 64) as i64 - 32,
            cpu_change_pct: ((h >> 24) % 60) as f64 - 30.0,
        };
        sim.add_simulation(VerticalSimulation {
            simulation_id: sim_id.clone(),
            vertical: vertical.clone(),
            change_type: ChangeType::ConfigurationChanged,
            change_description: desc.clone(),
            baseline_state: req
                .baseline_state
                .clone()
                .unwrap_or_else(|| "baseline".to_string()),
            simulated_state: format!("simulated:{}", desc),
            simulation_duration_ms: start.elapsed().as_millis() as u64,
            started_at: chrono::Utc::now(),
        });
        sim.add_result(SimulationResult {
            simulation_id: sim_id.clone(),
            vertical: vertical.clone(),
            success: true,
            performance_impact: perf.clone(),
            errors: vec![],
            warnings: vec![],
            confidence: 0.5 + ((h >> 32) % 50) as f64 / 100.0,
            completed_at: chrono::Utc::now(),
        });
        impacts.push(perf);
        created.push(sim_id);
    }
    drop(sim);
    persist_speculative(&data);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "simulated_verticals": verticals,
        "simulation_ids": created,
        "change_description": desc,
        "duration_ms": start.elapsed().as_millis() as u64,
        "metric_basis": "deterministic_estimate_not_measured",
        "performance_impact": impacts.first(),
        "performance_impacts": impacts,
        "engine": "byebut-lab::quantum_speculative_engine",
        "stateful": true,
    }))
}

/// POST /v1/quantum/speculative/timeline-branch — crea timeline + branch
/// reales en TimelineBranching (byebut-lab).
pub async fn speculative_timeline_branch(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<SpeculativeBranchRequest>,
) -> impl Responder {
    let desc = req
        .change_description
        .clone()
        .unwrap_or_else(|| "speculative branch".to_string());
    let parent = req
        .parent_timeline
        .clone()
        .unwrap_or_else(|| "prime".to_string());

    let mut tb = match data.speculative_timelines.lock() {
        Ok(g) => g,
        Err(_) => {
            return HttpResponse::InternalServerError()
                .json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    };

    let ts = chrono::Utc::now().timestamp_millis();
    let branch_timeline_id = format!("tl-{}", ts);
    let branch_id = format!("br-{}", ts);

    // Timeline padre si no existe
    if tb.timelines.get(&parent).is_none() {
        let _ = tb.create_timeline(&parent, "prime timeline", "{}".to_string(), None);
    }
    if let Err(e) = tb.create_timeline(
        &branch_timeline_id,
        &desc,
        format!("branch of {}", parent),
        Some(parent.clone()),
    ) {
        return HttpResponse::BadRequest()
            .json(serde_json::json!({"error":"TIMELINE","message":e.to_string()}));
    }
    let branch = match tb.create_branch(
        &branch_id,
        &parent,
        &branch_timeline_id,
        "speculative-api",
        &desc,
    ) {
        Ok(b) => b,
        Err(e) => {
            return HttpResponse::BadRequest()
                .json(serde_json::json!({"error":"BRANCH","message":e.to_string()}))
        }
    };
    drop(tb);
    persist_speculative(&data);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "branch": branch,
        "timeline_id": branch_timeline_id,
        "engine": "byebut-lab::quantum_speculative_engine",
        "stateful": true,
    }))
}

// ─── Selection / Transitions / Resonance (resto del engine) ────────────────

#[derive(Debug, Deserialize)]
pub struct DimensionAddRequest {
    #[serde(default)]
    pub dimension_id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub metrics: std::collections::HashMap<String, f64>,
}

#[derive(Debug, Deserialize)]
pub struct CriteriaAddRequest {
    #[serde(default)]
    pub criteria_id: Option<String>,
    pub metric_name: String,
    #[serde(default = "default_weight")]
    pub weight: f64,
    #[serde(default)]
    pub min_value: Option<f64>,
    #[serde(default)]
    pub max_value: Option<f64>,
    #[serde(default)]
    pub preferred_value: Option<f64>,
}

fn default_weight() -> f64 {
    1.0
}

#[derive(Debug, Deserialize)]
pub struct TransitionCreateRequest {
    pub from_dimension: String,
    pub to_dimension: String,
    #[serde(default)]
    pub zero_copy: bool,
}

#[derive(Debug, Deserialize)]
pub struct FrequencyAddRequest {
    #[serde(default)]
    pub frequency_id: Option<String>,
    pub dimension: String,
    pub frequency_hz: f64,
    #[serde(default)]
    pub phase_offset: f64,
    #[serde(default = "default_amplitude")]
    pub amplitude: f64,
    #[serde(default = "default_q")]
    pub quality_factor: f64,
}

fn default_amplitude() -> f64 {
    1.0
}
fn default_q() -> f64 {
    100.0
}

#[derive(Debug, Deserialize)]
pub struct ResonanceAchieveRequest {
    pub frequency_id: String,
}

/// POST /v1/quantum/speculative/selection/dimensions
pub async fn selection_add_dimension(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<DimensionAddRequest>,
) -> impl Responder {
    let ts = chrono::Utc::now().timestamp_millis();
    let dimension = Dimension {
        dimension_id: req
            .dimension_id
            .clone()
            .unwrap_or_else(|| format!("dim-{}", ts)),
        name: req.name.clone(),
        description: req.description.clone(),
        metrics: req.metrics.clone(),
        created_at: chrono::Utc::now(),
    };
    match data.speculative_selection.lock() {
        Ok(mut sel) => {
            sel.add_dimension(dimension.clone());
            drop(sel);
            persist_speculative(&data);
            HttpResponse::Ok().json(serde_json::json!({
                "success": true, "dimension": dimension, "stateful": true,
            }))
        }
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// POST /v1/quantum/speculative/selection/criteria
pub async fn selection_add_criteria(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<CriteriaAddRequest>,
) -> impl Responder {
    let ts = chrono::Utc::now().timestamp_millis();
    let criteria = SelectionCriteria {
        criteria_id: req
            .criteria_id
            .clone()
            .unwrap_or_else(|| format!("crit-{}", ts)),
        metric_name: req.metric_name.clone(),
        weight: req.weight,
        min_value: req.min_value,
        max_value: req.max_value,
        preferred_value: req.preferred_value,
    };
    match data.speculative_selection.lock() {
        Ok(mut sel) => {
            sel.add_criteria(criteria.clone());
            drop(sel);
            persist_speculative(&data);
            HttpResponse::Ok().json(serde_json::json!({
                "success": true, "criteria": criteria, "stateful": true,
            }))
        }
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// POST /v1/quantum/speculative/selection/select — elige la dimensión óptima
pub async fn selection_select(data: web::Data<QuantumSwarmState>) -> impl Responder {
    match data.speculative_selection.lock() {
        Ok(mut sel) => match sel.select_optimal_dimension() {
            Ok(event) => {
                drop(sel);
                persist_speculative(&data);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true, "selection": event, "stateful": true,
                }))
            }
            Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
                "success": false, "error": "SELECTION_FAILED", "message": e.to_string(),
            })),
        },
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// GET /v1/quantum/speculative/selection — dimensiones + criterios + historial
pub async fn selection_state(data: web::Data<QuantumSwarmState>) -> impl Responder {
    match data.speculative_selection.lock() {
        Ok(sel) => HttpResponse::Ok().json(serde_json::json!({
            "dimensions": sel.dimensions.values().collect::<Vec<_>>(),
            "criteria": sel.selection_criteria.values().collect::<Vec<_>>(),
            "history": sel.selection_history,
            "stateful": true,
        })),
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// POST /v1/quantum/speculative/transitions — transición zero-copy real
pub async fn transitions_create(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<TransitionCreateRequest>,
) -> impl Responder {
    match data.speculative_transitions.lock() {
        Ok(mut tr) => match tr.transition(&req.from_dimension, &req.to_dimension, req.zero_copy) {
            Ok(transition) => {
                drop(tr);
                persist_speculative(&data);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true, "transition": transition, "stateful": true,
                }))
            }
            Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
                "success": false, "error": "TRANSITION_FAILED", "message": e.to_string(),
            })),
        },
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct TransitionCacheRequest {
    pub transition_id: String,
    pub data: String,
}

/// POST /v1/quantum/speculative/transitions/cache — puebla el cache
/// zero-copy (sin esto el camino cache-hit de `transition()` es inalcanzable).
pub async fn transitions_cache(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<TransitionCacheRequest>,
) -> impl Responder {
    match data.speculative_transitions.lock() {
        Ok(mut tr) => {
            tr.cache_transition(&req.transition_id, req.data.clone());
            drop(tr);
            persist_speculative(&data);
            HttpResponse::Ok().json(serde_json::json!({
                "success": true,
                "transition_id": req.transition_id,
                "stateful": true,
            }))
        }
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// GET /v1/quantum/speculative/transitions — historial + cache
pub async fn transitions_state(data: web::Data<QuantumSwarmState>) -> impl Responder {
    match data.speculative_transitions.lock() {
        Ok(tr) => HttpResponse::Ok().json(serde_json::json!({
            "transitions": tr.transitions.values().collect::<Vec<_>>(),
            "history": tr.transition_history,
            "cached_transitions": tr.transition_cache.len(),
            "stateful": true,
        })),
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// POST /v1/quantum/speculative/resonance/frequencies
pub async fn resonance_add_frequency(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<FrequencyAddRequest>,
) -> impl Responder {
    let ts = chrono::Utc::now().timestamp_millis();
    let frequency = ResonanceFrequency {
        frequency_id: req
            .frequency_id
            .clone()
            .unwrap_or_else(|| format!("freq-{}", ts)),
        dimension: req.dimension.clone(),
        frequency_hz: req.frequency_hz,
        phase_offset: req.phase_offset,
        amplitude: req.amplitude,
        quality_factor: req.quality_factor,
    };
    match data.speculative_resonance.lock() {
        Ok(mut res) => {
            res.add_frequency(frequency.clone());
            drop(res);
            persist_speculative(&data);
            HttpResponse::Ok().json(serde_json::json!({
                "success": true, "frequency": frequency, "stateful": true,
            }))
        }
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// POST /v1/quantum/speculative/resonance/achieve
pub async fn resonance_achieve(
    data: web::Data<QuantumSwarmState>,
    req: web::Json<ResonanceAchieveRequest>,
) -> impl Responder {
    match data.speculative_resonance.lock() {
        Ok(mut res) => match res.achieve_resonance(&req.frequency_id) {
            Ok(event) => {
                drop(res);
                persist_speculative(&data);
                HttpResponse::Ok().json(serde_json::json!({
                    "success": true, "resonance": event, "stateful": true,
                }))
            }
            Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
                "success": false, "error": "RESONANCE_FAILED", "message": e.to_string(),
            })),
        },
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// GET /v1/quantum/speculative/resonance — frecuencias + historial
pub async fn resonance_state(data: web::Data<QuantumSwarmState>) -> impl Responder {
    match data.speculative_resonance.lock() {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "frequencies": res.resonance_frequencies.values().collect::<Vec<_>>(),
            "history": res.resonance_history,
            "stateful": true,
        })),
        Err(_) => {
            HttpResponse::InternalServerError().json(serde_json::json!({"error":"STATE_LOCK"}))
        }
    }
}

/// Configure Quantum Swarm Copilot routes
pub fn configure_quantum_swarm_routes(
    cfg: &mut web::ServiceConfig,
    state: web::Data<QuantumSwarmState>,
) {
    cfg.app_data(state)
        .route("/swarm/discover", web::post().to(discover_swarm))
        .route("/shark/scan", web::post().to(scan_shark))
        .route("/multiverse/fork", web::post().to(fork_multiverse))
        .route("/multiverse/collapse", web::post().to(collapse_multiverse))
        .route(
            "/mitochondrial/health",
            web::get().to(get_mitochondrial_health),
        )
        // Speculative engine real (byebut-lab) — wireado 2026-11-13
        .route(
            "/speculative/simulation",
            web::post().to(speculative_simulation),
        )
        .route(
            "/speculative/timeline-branch",
            web::post().to(speculative_timeline_branch),
        )
        // MultiDimensionalSelection / ZeroCopyTransitions / PhaseResonance
        // — subsistemas restantes del engine, wireados 2026-11-13.
        .route(
            "/speculative/selection/dimensions",
            web::post().to(selection_add_dimension),
        )
        .route(
            "/speculative/selection/criteria",
            web::post().to(selection_add_criteria),
        )
        .route(
            "/speculative/selection/select",
            web::post().to(selection_select),
        )
        .route("/speculative/selection", web::get().to(selection_state))
        .route(
            "/speculative/transitions",
            web::post().to(transitions_create),
        )
        .route(
            "/speculative/transitions/cache",
            web::post().to(transitions_cache),
        )
        .route("/speculative/transitions", web::get().to(transitions_state))
        .route(
            "/speculative/resonance/frequencies",
            web::post().to(resonance_add_frequency),
        )
        .route(
            "/speculative/resonance/achieve",
            web::post().to(resonance_achieve),
        )
        .route("/speculative/resonance", web::get().to(resonance_state));
}
