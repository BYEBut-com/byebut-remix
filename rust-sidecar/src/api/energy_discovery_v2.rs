//! Energy Discovery API Endpoints
//!
//! Revolutionary endpoints for energy discovery and code-to-energy conversion

use crate::modules::energy_discovery_v2::{
    EnergyDiscoveryEngine, MaterialStructure, SimulationParams,
};
use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use sha2::Digest;

#[derive(Debug, Deserialize)]
pub struct AnalyzeMolecularRequest {
    pub name: String,
    pub formula: String,
    pub atoms: usize,
    pub energy_level: f64,
}

#[derive(Debug, Deserialize)]
pub struct SimulatePhysicsRequest {
    pub temperature: f64,
    pub pressure: f64,
    pub iterations: usize,
    pub material_count: usize,
}

#[derive(Debug, Deserialize)]
pub struct CodeToEnergyRequest {
    pub code: String,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
    pub timestamp: String,
}

/// Analyze molecular structure
pub async fn analyze_molecular(req: web::Json<AnalyzeMolecularRequest>) -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();

    let material = MaterialStructure {
        name: req.name.clone(),
        formula: req.formula.clone(),
        atoms: req.atoms,
        energy_level: req.energy_level,
    };

    match engine.analyze_molecular(material).await {
        Ok(analysis) => {
            let response = ApiResponse {
                success: true,
                data: Some(analysis),
                error: None,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = ApiResponse::<()> {
                success: false,
                data: None,
                error: Some(e),
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Simulate energy system
pub async fn simulate_energy_system(
    req: web::Json<SimulatePhysicsRequest>,
) -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();

    let params = SimulationParams {
        temperature: req.temperature,
        pressure: req.pressure,
        iterations: req.iterations,
    };

    match engine
        .simulate_energy_system(params, req.material_count)
        .await
    {
        Ok(simulation) => {
            let response = ApiResponse {
                success: true,
                data: Some(simulation),
                error: None,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = ApiResponse::<()> {
                success: false,
                data: None,
                error: Some(e),
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Discover new energy sources
pub async fn discover_energy_sources() -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();

    match engine.discover_energy_sources().await {
        Ok(discoveries) => {
            let response = ApiResponse {
                success: true,
                data: Some(discoveries),
                error: None,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = ApiResponse::<Vec<()>> {
                success: false,
                data: None,
                error: Some(e),
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Convert code to energy
pub async fn code_to_energy(req: web::Json<CodeToEnergyRequest>) -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();

    match engine.code_to_energy(&req.code).await {
        Ok(result) => {
            let response = ApiResponse {
                success: true,
                data: Some(result),
                error: None,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = ApiResponse::<()> {
                success: false,
                data: None,
                error: Some(e),
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchSimulateRequest {
    pub materials: Vec<MaterialStructure>,
    pub params: SimulationParams,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchSimulationResult {
    pub material_name: String,
    pub result: crate::modules::energy_discovery_v2::AnalysisResult,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchSimulateResponse {
    pub results: Vec<BatchSimulationResult>,
    pub total_execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListDiscoveriesResponse {
    pub discoveries: Vec<crate::modules::energy_discovery_v2::EnergyDiscovery>,
    pub total: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct EsgCertificate {
    pub certificate_id: String,
    pub discoveries: Vec<crate::modules::energy_discovery_v2::EnergyDiscovery>,
    pub total_carbon_offset_kg: f64,
    pub verification_hash: String,
    pub issued_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportEsgRequest {
    pub discovery_ids: Vec<String>,
    pub format: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportEsgResponse {
    pub certificate: EsgCertificate,
    pub merkle_root: String,
    pub exported_at: String,
}

/// Batch simulate multiple materials
pub async fn batch_simulate(req: web::Json<BatchSimulateRequest>) -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();
    let mut results = Vec::new();
    let start = std::time::Instant::now();

    for material in &req.materials {
        let loop_start = std::time::Instant::now();
        match engine.analyze_molecular(material.clone()).await {
            Ok(analysis) => {
                results.push(BatchSimulationResult {
                    material_name: material.name.clone(),
                    result: analysis,
                    execution_time_ms: loop_start.elapsed().as_millis() as u64,
                });
            }
            Err(_) => {
                // Continue batch processing on error
            }
        }
    }

    let total_time = start.elapsed().as_millis() as u64;
    let response = ApiResponse {
        success: true,
        data: Some(BatchSimulateResponse {
            results,
            total_execution_time_ms: total_time,
        }),
        error: None,
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    Ok(HttpResponse::Ok().json(response))
}

/// List discoveries
pub async fn list_discoveries(
    req: web::Query<std::collections::HashMap<String, String>>,
) -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();
    let limit = req
        .get("limit")
        .and_then(|s| s.parse::<usize>().ok())
        .unwrap_or(100);

    match engine.discover_energy_sources().await {
        Ok(mut discoveries) => {
            discoveries.truncate(limit);
            let response = ApiResponse {
                success: true,
                data: Some(ListDiscoveriesResponse {
                    total: discoveries.len(),
                    discoveries,
                }),
                error: None,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = ApiResponse::<ListDiscoveriesResponse> {
                success: false,
                data: None,
                error: Some(e),
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Export to ESG certificate
pub async fn export_esg(req: web::Json<ExportEsgRequest>) -> Result<HttpResponse> {
    let engine = EnergyDiscoveryEngine::new();

    match engine.discover_energy_sources().await {
        Ok(all_discoveries) => {
            let discoveries: Vec<_> = all_discoveries
                .into_iter()
                .filter(|d| req.discovery_ids.contains(&d.id))
                .collect();

            // Simple verification hash: join IDs and hash
            let mut hasher = sha2::Sha256::new();
            for id in &req.discovery_ids {
                hasher.update(id.as_bytes());
            }
            let verification_hash = format!("{:x}", hasher.finalize());

            let total_carbon_offset_kg = discoveries.len() as f64 * 0.5;

            let certificate = EsgCertificate {
                certificate_id: format!(
                    "ESG-{}",
                    uuid::Uuid::new_v4()
                        .to_string()
                        .split('-')
                        .next()
                        .unwrap_or("XX")
                ),
                discoveries: discoveries.clone(),
                total_carbon_offset_kg,
                verification_hash: verification_hash.clone(),
                issued_at: chrono::Utc::now().to_rfc3339(),
            };

            let response = ApiResponse {
                success: true,
                data: Some(ExportEsgResponse {
                    certificate,
                    merkle_root: verification_hash,
                    exported_at: chrono::Utc::now().to_rfc3339(),
                }),
                error: None,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = ApiResponse::<ExportEsgResponse> {
                success: false,
                data: None,
                error: Some(e),
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Configure routes
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/energy")
            .route("/analyze-molecular", web::post().to(analyze_molecular))
            .route("/simulate-physics", web::post().to(simulate_energy_system))
            .route("/discover", web::post().to(discover_energy_sources))
            .route("/code-to-energy", web::post().to(code_to_energy))
            .route("/batch-simulate", web::post().to(batch_simulate))
            .route("/discoveries", web::get().to(list_discoveries))
            .route("/export-esg", web::post().to(export_esg)),
    );
}
