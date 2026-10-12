//! Energy Discovery API Endpoints
//!
//! Revolutionary endpoints for energy discovery and code-to-energy conversion

use crate::modules::energy_discovery_v2::{
    EnergyDiscoveryEngine, MaterialStructure, SimulationParams,
};
use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};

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

/// Configure routes
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/energy")
            .route("/analyze-molecular", web::post().to(analyze_molecular))
            .route("/simulate-physics", web::post().to(simulate_energy_system))
            .route("/discover-sources", web::get().to(discover_energy_sources))
            .route("/code-to-energy", web::post().to(code_to_energy)),
    );
}
