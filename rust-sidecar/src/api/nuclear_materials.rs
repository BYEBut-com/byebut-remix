//! Nuclear Materials API Endpoints
//!
//! Endpoints para el Nuclear Material Science (NMS)
//! Fase 4: Implementación completa

use crate::modules::nuclear_material_science::{NuclearMaterialScience, RadiationType};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

/// Análisis de materiales nuclear request
#[derive(Debug, Deserialize)]
pub struct NuclearMaterialRequest {
    pub material_id: String,
}

/// Simulación de mutación request
#[derive(Debug, Deserialize)]
pub struct MutationSimulationRequest {
    pub material_id: String,
    pub radiation_type: String,
    pub dose_gy: f64,
}

/// Análisis de estabilidad request
#[derive(Debug, Deserialize)]
pub struct StabilityAnalysisRequest {
    pub material_id: String,
    pub temperature_celsius: f64,
    pub radiation_dose: f64,
}

/// Optimización de irradiación request
#[derive(Debug, Deserialize)]
pub struct IrradiationOptimizationRequest {
    pub material_id: String,
    pub target_traits: Vec<String>,
}

/// Endpoint para análisis de materiales nuclear completo
pub async fn analyze_material_nuclear(req: web::Json<NuclearMaterialRequest>) -> impl Responder {
    let nms = NuclearMaterialScience::default();

    match nms.analyze_material_nuclear(&req.material_id).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para simulación de mutación radiactiva
pub async fn simulate_mutation(req: web::Json<MutationSimulationRequest>) -> impl Responder {
    let nms = NuclearMaterialScience::default();

    let radiation_type = match req.radiation_type.as_str() {
        "gamma" => RadiationType::Gamma,
        "neutron" => RadiationType::Neutron,
        "alpha" => RadiationType::Alpha,
        "beta" => RadiationType::Beta,
        "xray" => RadiationType::XRay,
        _ => RadiationType::Gamma,
    };

    match nms
        .simulate_mutation(&req.material_id, radiation_type, req.dose_gy)
        .await
    {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para análisis de estabilidad nuclear
pub async fn analyze_stability(req: web::Json<StabilityAnalysisRequest>) -> impl Responder {
    let nms = NuclearMaterialScience::default();

    let conditions = crate::modules::nuclear_material_science::StabilityTestConditions {
        temperature_celsius: req.temperature_celsius,
        radiation_dose: req.radiation_dose,
        pressure_atm: 1.0,
    };

    match nms.analyze_stability(&req.material_id, conditions).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para optimización de irradiación
pub async fn optimize_irradiation(
    req: web::Json<IrradiationOptimizationRequest>,
) -> impl Responder {
    let nms = NuclearMaterialScience::default();

    match nms
        .optimize_irradiation(&req.material_id, req.target_traits.clone())
        .await
    {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para descubrimiento de materiales bio-energéticos
pub async fn discover_bio_energy() -> impl Responder {
    let nms = NuclearMaterialScience::default();

    match nms.discover_bio_energy_materials().await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Configurar rutas de materiales nucleares
pub fn configure_nuclear_materials_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/analyze", web::post().to(analyze_material_nuclear))
        .route("/mutation-simulate", web::post().to(simulate_mutation))
        .route("/stability-analyze", web::post().to(analyze_stability))
        .route(
            "/irradiation-optimize",
            web::post().to(optimize_irradiation),
        )
        .route("/bio-energy-discover", web::post().to(discover_bio_energy));
}
