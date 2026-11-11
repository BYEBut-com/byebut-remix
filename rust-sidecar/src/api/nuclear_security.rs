//! Nuclear Security API Endpoints
//!
//! Endpoints para el Nuclear Security Integration (NSI)
//! Fase 5: Implementación completa

use crate::modules::nuclear_security_integration::{
    AnomalyType, NuclearSecurityIntegration, RadiationReading,
};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

/// Verificación de seguridad nuclear request
#[derive(Debug, Deserialize)]
pub struct NuclearSecurityRequest {
    pub facility_id: String,
}

/// Detección de anomalías request
#[derive(Debug, Deserialize)]
pub struct AnomalyDetectionRequest {
    pub radiation_readings: Vec<RadiationReadingInput>,
}

/// Lectura de radiación input
#[derive(Debug, Deserialize)]
pub struct RadiationReadingInput {
    pub location: String,
    pub radiation_level: f64,
    pub isotopic_signature: String,
}

/// Respuesta a emergencia request
#[derive(Debug, Deserialize)]
pub struct EmergencyResponseRequest {
    pub facility_id: String,
    pub emergency_type: String,
}

/// Endpoint para verificación de seguridad nuclear
pub async fn verify_nuclear_security(req: web::Json<NuclearSecurityRequest>) -> impl Responder {
    let nsi = NuclearSecurityIntegration::default();

    match nsi.verify_nuclear_security(&req.facility_id).await {
        Ok(protocol) => HttpResponse::Ok().json(protocol),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para detección de anomalías radiológicas
pub async fn detect_anomalies(req: web::Json<AnomalyDetectionRequest>) -> impl Responder {
    let nsi = NuclearSecurityIntegration::default();

    let readings: Vec<RadiationReading> = req
        .radiation_readings
        .iter()
        .map(|r| RadiationReading {
            location: r.location.clone(),
            radiation_level: r.radiation_level,
            isotopic_signature: r.isotopic_signature.clone(),
        })
        .collect();

    match nsi.detect_radiological_anomalies(readings).await {
        Ok(anomalies) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "anomalies_detected": anomalies.len(),
            "anomalies": anomalies
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para respuesta a emergencia nuclear
pub async fn emergency_respond(req: web::Json<EmergencyResponseRequest>) -> impl Responder {
    let nsi = NuclearSecurityIntegration::default();

    let emergency_type = match req.emergency_type.as_str() {
        "radiation_spike" => AnomalyType::RadiationSpike,
        "isotopic_anomaly" => AnomalyType::IsotopicAnomaly,
        "unauthorized_material" => AnomalyType::UnauthorizedMaterial,
        "shielding_failure" => AnomalyType::ShieldingFailure,
        "contamination" => AnomalyType::Contamination,
        _ => AnomalyType::RadiationSpike,
    };

    match nsi
        .initiate_emergency_response(&req.facility_id, emergency_type)
        .await
    {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para obtener anomalías detectadas
pub async fn get_anomalies() -> impl Responder {
    let nsi = NuclearSecurityIntegration::default();
    let anomalies = nsi.get_detected_anomalies().await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "total_anomalies": anomalies.len(),
        "anomalies": anomalies
    }))
}

/// Configurar rutas de seguridad nuclear
pub fn configure_nuclear_security_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/verify", web::post().to(verify_nuclear_security))
        .route("/anomaly-detect", web::post().to(detect_anomalies))
        .route("/emergency-respond", web::post().to(emergency_respond))
        .route("/anomalies", web::get().to(get_anomalies));
}
