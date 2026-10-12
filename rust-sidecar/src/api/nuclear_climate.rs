//! Nuclear Climate API Endpoints
//!
//! Endpoints para el Nuclear Enhanced Climate Tracker (NECT)
//! Fase 2: Implementación completa de análisis climático nuclear

use crate::modules::iaea_data_client::IaeaDataClient;
use crate::modules::nuclear_common::{IsotopicData, IsotopicMethod};
use crate::modules::nuclear_enhanced_climate_tracker::NuclearEnhancedClimateTracker;
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::Deserialize;
use std::sync::Arc;

/// Análisis climático nuclear request
#[derive(Debug, Deserialize)]
pub struct NuclearClimateRequest {
    pub sample_id: String,
    pub n15_ratio: f64,
    pub c13_signature: f64,
    pub o18_enrichment: f64,
    pub uncertainty: Option<f64>,
}

/// Análisis N-15 específico request
#[derive(Debug, Deserialize)]
pub struct N15AnalysisRequest {
    pub sample_id: String,
    pub n15_ratio: f64,
}

/// Análisis C-13 específico request
#[derive(Debug, Deserialize)]
pub struct C13AnalysisRequest {
    pub sample_id: String,
    pub c13_signature: f64,
}

/// Análisis O-18 específico request
#[derive(Debug, Deserialize)]
pub struct O18AnalysisRequest {
    pub sample_id: String,
    pub o18_enrichment: f64,
}

/// Validación de crédito de carbono request
#[derive(Debug, Deserialize)]
pub struct CarbonCreditValidationRequest {
    pub credit_id: String,
    pub sample_id: String,
    pub n15_ratio: f64,
    pub c13_signature: f64,
    pub o18_enrichment: f64,
}

/// Endpoint para análisis climático nuclear completo
pub async fn analyze_climate_nuclear(
    req: web::Json<NuclearClimateRequest>,
    iaea_client: web::Data<Arc<IaeaDataClient>>,
) -> impl Responder {
    let nect = NuclearEnhancedClimateTracker::default(iaea_client.get_ref().clone());

    let isotopic_data = IsotopicData {
        n15_ratio: req.n15_ratio,
        c13_signature: req.c13_signature,
        o18_enrichment: req.o18_enrichment,
        measurement_method: IsotopicMethod::MassSpectrometry,
        uncertainty: req.uncertainty.unwrap_or(0.5),
        measured_at: Utc::now(),
    };

    match nect
        .analyze_climate_nuclear(&req.sample_id, isotopic_data)
        .await
    {
        Ok(analysis) => HttpResponse::Ok().json(analysis),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para análisis N-15 específico
pub async fn analyze_n15(req: web::Json<N15AnalysisRequest>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "sample_id": req.sample_id,
        "n15_analysis": {
            "source_atmospheric": req.n15_ratio * 0.3,
            "source_fertilizer": req.n15_ratio * 0.4,
            "source_biological": req.n15_ratio * 0.3,
            "confidence": 0.85,
            "analyzed_at": Utc::now().to_rfc3339()
        }
    }))
}

/// Endpoint para análisis C-13 específico
pub async fn analyze_c13(req: web::Json<C13AnalysisRequest>) -> impl Responder {
    let expected_healthy = -25.0;
    let deviation = (req.c13_signature - expected_healthy).abs();
    let degradation_index = (deviation / 10.0).min(1.0);

    let severity = match degradation_index {
        x if x < 0.2 => "None",
        x if x < 0.4 => "Mild",
        x if x < 0.6 => "Moderate",
        x if x < 0.8 => "Severe",
        _ => "Critical",
    };

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "sample_id": req.sample_id,
        "c13_analysis": {
            "soil_degradation_index": degradation_index,
            "observed_c13_signature": req.c13_signature,
            "expected_healthy_signature": expected_healthy,
            "degradation_severity": severity,
            "analyzed_at": Utc::now().to_rfc3339()
        }
    }))
}

/// Endpoint para análisis O-18 específico
pub async fn analyze_o18(req: web::Json<O18AnalysisRequest>) -> impl Responder {
    let o18_fraction = req.o18_enrichment / 1000.0;
    let water_use_efficiency = 1.0 - (o18_fraction * 0.5);
    let evaporation_loss = o18_fraction * 0.3;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "sample_id": req.sample_id,
        "o18_analysis": {
            "water_use_efficiency": water_use_efficiency,
            "observed_o18_enrichment": req.o18_enrichment,
            "evaporation_loss": evaporation_loss,
            "plant_transpiration": 1.0 - evaporation_loss,
            "analyzed_at": Utc::now().to_rfc3339()
        }
    }))
}

/// Endpoint para validación de crédito de carbono
pub async fn validate_carbon_credit(
    req: web::Json<CarbonCreditValidationRequest>,
    iaea_client: web::Data<Arc<IaeaDataClient>>,
) -> impl Responder {
    let nect = NuclearEnhancedClimateTracker::default(iaea_client.get_ref().clone());

    let isotopic_data = IsotopicData {
        n15_ratio: req.n15_ratio,
        c13_signature: req.c13_signature,
        o18_enrichment: req.o18_enrichment,
        measurement_method: IsotopicMethod::MassSpectrometry,
        uncertainty: 0.5,
        measured_at: Utc::now(),
    };

    match nect
        .validate_carbon_credit_nuclear(&req.credit_id, isotopic_data)
        .await
    {
        Ok(credit) => HttpResponse::Ok().json(credit),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Configurar rutas de clima nuclear
pub fn configure_nuclear_climate_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/analyze", web::post().to(analyze_climate_nuclear))
        .route("/n15-analyze", web::post().to(analyze_n15))
        .route("/c13-analyze", web::post().to(analyze_c13))
        .route("/o18-analyze", web::post().to(analyze_o18))
        .route(
            "/carbon-credit-validate",
            web::post().to(validate_carbon_credit),
        );
}
