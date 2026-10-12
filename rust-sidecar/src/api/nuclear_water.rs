//! Nuclear Water API Endpoints
//!
//! Endpoints para el Nuclear Water Intelligence (NWI)
//! Fase 3: Implementación completa

use crate::modules::nuclear_water_intelligence::{
    NuclearWaterIntelligence, TracerType, WaterTracer,
};
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::Deserialize;

/// Análisis de agua nuclear request
#[derive(Debug, Deserialize)]
pub struct NuclearWaterRequest {
    pub sample_id: String,
}

/// Cosmic ray neutron sensor request
#[derive(Debug, Deserialize)]
pub struct NeutronSensorRequest {
    pub location: String,
}

/// Optimización de riego request
#[derive(Debug, Deserialize)]
pub struct IrrigationOptimizationRequest {
    pub crop_type: String,
    pub soil_moisture: f64,
}

/// Análisis de calidad de agua request
#[derive(Debug, Deserialize)]
pub struct WaterQualityRequest {
    pub sample_id: String,
    pub tracers: Vec<TracerData>,
}

/// Datos de trazador
#[derive(Debug, Deserialize)]
pub struct TracerData {
    pub tracer_type: String,
    pub concentration: f64,
}

/// Endpoint para análisis de agua nuclear completo
pub async fn analyze_water_nuclear(req: web::Json<NuclearWaterRequest>) -> impl Responder {
    let nwi = NuclearWaterIntelligence::default();

    match nwi.analyze_water_nuclear(&req.sample_id).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para simulación de cosmic ray neutron sensor
pub async fn neutron_sensor_simulate(req: web::Json<NeutronSensorRequest>) -> impl Responder {
    let nwi = NuclearWaterIntelligence::default();

    match nwi.simulate_cosmic_ray_neutron(&req.location).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para optimización de riego
pub async fn optimize_irrigation(req: web::Json<IrrigationOptimizationRequest>) -> impl Responder {
    let nwi = NuclearWaterIntelligence::default();

    match nwi
        .optimize_irrigation(&req.crop_type, req.soil_moisture)
        .await
    {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para análisis de calidad de agua
pub async fn analyze_water_quality(req: web::Json<WaterQualityRequest>) -> impl Responder {
    let nwi = NuclearWaterIntelligence::default();

    let tracers: Vec<WaterTracer> = req
        .tracers
        .iter()
        .map(|t| {
            let tracer_type = match t.tracer_type.as_str() {
                "Deuterium" => TracerType::Deuterium,
                "Tritium" => TracerType::Tritium,
                "Oxygen18" => TracerType::Oxygen18,
                "Krypton85" => TracerType::Krypton85,
                _ => TracerType::Oxygen18,
            };
            WaterTracer {
                tracer_type,
                concentration: t.concentration,
                half_life: 0.0,
                detection_limit: 0.0001,
                measured_at: Utc::now(),
            }
        })
        .collect();

    match nwi.analyze_water_quality(&req.sample_id, tracers).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Configurar rutas de agua nuclear
pub fn configure_nuclear_water_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/analyze", web::post().to(analyze_water_nuclear))
        .route("/neutron-sensor", web::post().to(neutron_sensor_simulate))
        .route("/optimize-irrigation", web::post().to(optimize_irrigation))
        .route("/quality-analyze", web::post().to(analyze_water_quality));
}
