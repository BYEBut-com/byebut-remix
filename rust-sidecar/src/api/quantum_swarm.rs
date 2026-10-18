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

// ─── State ─────────────────────────────────────────────────────────────────

/// Shared state for the Quantum Swarm Copilot API
pub struct QuantumSwarmState {
    pub multiverse: Arc<MultiverseRouter>,
}

impl Default for QuantumSwarmState {
    fn default() -> Self {
        Self {
            multiverse: Arc::new(MultiverseRouter::new()),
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
    let mito = MitochondrialSystem::new();
    let health = mito.health_metrics();
    let gradient = mito.energy_gradient();

    // Find bottleneck (stage with lowest efficiency)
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

    // Apoptosis queue is private, so we return empty for now
    let apoptosis_queue: Vec<serde_json::Value> = Vec::new();

    HttpResponse::Ok().json(MitochondrialHealthResponse {
        health_metrics: health,
        energy_gradient: gradient,
        apoptosis_queue,
        bottleneck,
    })
}

// ─── Route Configuration ───────────────────────────────────────────────────

/// Configure Quantum Swarm Copilot routes
pub fn configure_quantum_swarm_routes(
    cfg: &mut web::ServiceConfig,
    state: web::Data<QuantumSwarmState>,
) {
    cfg.service(
        web::scope("/api/v1/quantum")
            .app_data(state)
            .route("/swarm/discover", web::post().to(discover_swarm))
            .route("/shark/scan", web::post().to(scan_shark))
            .route("/multiverse/fork", web::post().to(fork_multiverse))
            .route("/multiverse/collapse", web::post().to(collapse_multiverse))
            .route(
                "/mitochondrial/health",
                web::get().to(get_mitochondrial_health),
            ),
    );
}
