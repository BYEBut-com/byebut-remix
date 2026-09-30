//! API endpoints for Energy Discovery Engine
//!
//! Revolutionary endpoints for:
//! - Molecular analysis and energy calculation 
//! - Physics simulation for new materials
//! - Autonomous energy source discovery
//! - Code-to-energy conversion

use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use crate::modules::energy_discovery::{
    EnergyDiscoveryEngine, EnergyDiscoveryConfig, MolecularStructure, 
    PhysicsSimParams, Material, EnergyDiscovery, CodeEnergyResult
};

/// Request para análisis molecular
#[derive(Debug, Deserialize)]
pub struct MolecularAnalysisRequest {
    pub structure: MolecularStructure,
}

/// Request para simulación física
#[derive(Debug, Deserialize)]
pub struct PhysicsSimulationRequest {
    pub params: PhysicsSimParams,
    pub materials: Vec<Material>,
}

/// Request para código-a-energía
#[derive(Debug, Deserialize)]
pub struct CodeToEnergyRequest {
    pub code: String,
}

/// Response genérica para energy discovery
#[derive(Debug, Serialize)]
pub struct EnergyDiscoveryResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
    pub execution_time_ms: u64,
}

/// Análisis molecular ultra-rápido
pub async fn analyze_molecular_structure(
    req: web::Json<MolecularAnalysisRequest>,
) -> Result<HttpResponse> {
    let start_time = std::time::Instant::now();
    
    let config = EnergyDiscoveryConfig::default();
    let engine = EnergyDiscoveryEngine::new(config);
    
    match engine.analyze_molecular_structure(&req.structure).await {
        Ok(analysis_result) => {
            let response = EnergyDiscoveryResponse {
                success: true,
                data: Some(analysis_result),
                error: None,
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = EnergyDiscoveryResponse::<()> {
                success: false,
                data: None,
                error: Some(e.to_string()),
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Simulación física masiva
pub async fn simulate_energy_system(
    req: web::Json<PhysicsSimulationRequest>,
) -> Result<HttpResponse> {
    let start_time = std::time::Instant::now();
    
    let config = EnergyDiscoveryConfig::default();
    let engine = EnergyDiscoveryEngine::new(config);
    
    match engine.simulate_energy_system(req.params.clone(), req.materials.clone()).await {
        Ok(simulation_result) => {
            let response = EnergyDiscoveryResponse {
                success: true,
                data: Some(simulation_result),
                error: None,
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = EnergyDiscoveryResponse::<()> {
                success: false,
                data: None,
                error: Some(e.to_string()),
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Descubrimiento autónomo de energía
pub async fn discover_energy_sources() -> Result<HttpResponse> {
    let start_time = std::time::Instant::now();
    
    let config = EnergyDiscoveryConfig::default();
    let engine = EnergyDiscoveryEngine::new(config);
    
    match engine.discover_new_energy_sources().await {
        Ok(discoveries) => {
            let response = EnergyDiscoveryResponse {
                success: true,
                data: Some(discoveries),
                error: None,
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = EnergyDiscoveryResponse::<Vec<EnergyDiscovery>> {
                success: false,
                data: None,
                error: Some(e.to_string()),
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Código-a-energía revolucionario
pub async fn code_to_energy(
    req: web::Json<CodeToEnergyRequest>,
) -> Result<HttpResponse> {
    let start_time = std::time::Instant::now();
    
    let config = EnergyDiscoveryConfig::default();
    let engine = EnergyDiscoveryEngine::new(config);
    
    match engine.code_to_energy_bridge(&req.code).await {
        Ok(energy_result) => {
            let response = EnergyDiscoveryResponse {
                success: true,
                data: Some(energy_result),
                error: None,
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::Ok().json(response))
        }
        Err(e) => {
            let response = EnergyDiscoveryResponse::<CodeEnergyResult> {
                success: false,
                data: None,
                error: Some(e.to_string()),
                execution_time_ms: start_time.elapsed().as_millis() as u64,
            };
            Ok(HttpResponse::InternalServerError().json(response))
        }
    }
}

/// Configurar rutas del Energy Discovery Engine
pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/energy-discovery")
            .route("/analyze-molecular", web::post().to(analyze_molecular_structure))
            .route("/simulate-physics", web::post().to(simulate_energy_system))
            .route("/discover-sources", web::get().to(discover_energy_sources))
            .route("/code-to-energy", web::post().to(code_to_energy))
    );
}