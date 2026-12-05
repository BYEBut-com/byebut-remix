//! Nuclear Base API Endpoints
//!
//! Endpoints base para la integración nuclear IAEA en el Rust Sidecar.
//! Proporciona endpoints fundamentales para:
//! - Estado de integración IAEA
//! - Datos isotópicos por elemento
//! - Niveles de radiación
//! - Verificación de datos nucleares

use crate::modules::iaea_data_client::{CacheStats, IaeaDataClient};
use crate::modules::nuclear_common::{NuclearCalculations, NuclearCategory};
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

/// Estado de integración IAEA
#[derive(Debug, Serialize, Deserialize)]
pub struct NuclearIntegrationStatus {
    /// ID de la integración
    pub integration_id: String,
    /// Estado de conexión
    pub connection_status: ConnectionStatus,
    /// APIs conectadas
    pub connected_apis: Vec<String>,
    /// Última sincronización
    pub last_sync: Option<String>,
    /// Estadísticas de cache
    pub cache_stats: CacheStats,
    /// Compliance IAEA
    pub iaea_compliance: bool,
    /// Versión de integración
    pub version: String,
}

/// Estado de conexión
#[derive(Debug, Serialize, Deserialize, PartialEq)]
pub enum ConnectionStatus {
    Connected,
    Disconnected,
    PartiallyConnected,
    Error,
}

/// Solicitud de verificación nuclear
#[derive(Debug, Deserialize)]
pub struct NuclearVerificationRequest {
    pub data: String,
    pub verification_method: String,
    /// Hash SHA-256 esperado para comparar; si falta, solo se calcula el hash.
    #[serde(default)]
    pub expected_hash: Option<String>,
}

/// Respuesta de verificación
#[derive(Debug, Serialize)]
pub struct NuclearVerificationResponse {
    pub is_valid: bool,
    pub integrity_hash: String,
    pub verification_method: String,
    pub confidence: f64,
}

/// Solicitud de análisis de radiación
#[derive(Debug, Deserialize)]
pub struct RadiationAnalysisRequest {
    pub alpha_bq: f64,
    pub beta_bq: f64,
    pub gamma_bq: f64,
    pub category: String,
}

/// Respuesta de análisis de radiación
#[derive(Debug, Serialize)]
pub struct RadiationAnalysisResponse {
    pub dose_rate_svh: f64,
    pub within_limits: bool,
    pub category: String,
    pub limit_threshold: f64,
}

/// Endpoint para obtener estado de integración IAEA — probe real + cache stats.
pub async fn get_nuclear_status(client: web::Data<Arc<IaeaDataClient>>) -> impl Responder {
    let connected = client.probe_connectivity().await;
    let cache_stats = client.get_cache_stats().await;

    let status = NuclearIntegrationStatus {
        integration_id: "NUCLEAR-INTEGRATION-V1".to_string(),
        connection_status: if connected {
            ConnectionStatus::Connected
        } else {
            ConnectionStatus::Disconnected
        },
        connected_apis: vec![
            "ENDF/B".to_string(),
            "NNDC".to_string(),
            "INIS".to_string(),
            "IAEA Climate".to_string(),
            "IAEA Water".to_string(),
        ],
        last_sync: Some(chrono::Utc::now().to_rfc3339()),
        cache_stats,
        iaea_compliance: connected,
        version: "1.0.0".to_string(),
    };

    HttpResponse::Ok().json(status)
}

/// Endpoint para obtener datos isotópicos de un elemento — IaeaDataClient real
/// (NNDC con cache; el cliente tiene fallback interno si la API falla).
pub async fn get_isotopic_data(
    client: web::Data<Arc<IaeaDataClient>>,
    path: web::Path<String>,
) -> impl Responder {
    let element = path.into_inner();
    match client.get_isotopic_data(&element).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "error": "iaea_fetch_failed",
            "message": e,
        })),
    }
}

/// Endpoint para obtener datos de secciones eficaces — ENDF vía IaeaDataClient.
pub async fn get_cross_section_data(
    client: web::Data<Arc<IaeaDataClient>>,
    path: web::Path<String>,
) -> impl Responder {
    let isotope = path.into_inner();
    match client.get_cross_section_data(&isotope).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "error": "iaea_fetch_failed",
            "message": e,
        })),
    }
}

/// Endpoint para obtener publicaciones IAEA — INIS vía IaeaDataClient.
pub async fn get_publications(
    client: web::Data<Arc<IaeaDataClient>>,
    path: web::Path<String>,
) -> impl Responder {
    let category = path.into_inner();
    match client.get_publications(&category).await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "error": "iaea_fetch_failed",
            "message": e,
        })),
    }
}

/// Endpoint para obtener protocolos de clima IAEA — vía IaeaDataClient.
pub async fn get_climate_protocols(client: web::Data<Arc<IaeaDataClient>>) -> impl Responder {
    match client.get_climate_protocols().await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "error": "iaea_fetch_failed",
            "message": e,
        })),
    }
}

/// Endpoint para obtener protocolos de agua IAEA — vía IaeaDataClient.
pub async fn get_water_protocols(client: web::Data<Arc<IaeaDataClient>>) -> impl Responder {
    match client.get_water_protocols().await {
        Ok(data) => HttpResponse::Ok().json(data),
        Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
            "error": "iaea_fetch_failed",
            "message": e,
        })),
    }
}

/// Endpoint para verificar datos nucleares
pub async fn verify_nuclear_data(req: web::Json<NuclearVerificationRequest>) -> impl Responder {
    use sha2::{Digest, Sha256};

    let mut hasher = Sha256::new();
    hasher.update(req.data.as_bytes());
    let integrity_hash = hex::encode(hasher.finalize());

    // is_valid solo es true si el cliente proveyó un hash esperado y coincide.
    // Sin hash de referencia no hay nada que "verificar" — no inventamos validez.
    let is_valid = req
        .expected_hash
        .as_deref()
        .map(|expected| expected.eq_ignore_ascii_case(&integrity_hash))
        .unwrap_or(false);
    let confidence = if req.expected_hash.is_some() {
        if is_valid {
            1.0
        } else {
            0.0
        }
    } else {
        // Solo cómputo de hash: confianza neutra en la integridad del cálculo.
        0.5
    };

    let response = NuclearVerificationResponse {
        is_valid,
        integrity_hash,
        verification_method: req.verification_method.clone(),
        confidence,
    };

    HttpResponse::Ok().json(response)
}

/// Endpoint para analizar niveles de radiación
pub async fn analyze_radiation(req: web::Json<RadiationAnalysisRequest>) -> impl Responder {
    let dose_rate =
        NuclearCalculations::calculate_effective_dose_rate(req.alpha_bq, req.beta_bq, req.gamma_bq);

    let category = match req.category.as_str() {
        "nuclear_safety" => NuclearCategory::NuclearSafety,
        "environmental" => NuclearCategory::EnvironmentalProtection,
        "health" => NuclearCategory::Health,
        _ => NuclearCategory::NuclearSafety,
    };

    let within_limits = NuclearCalculations::verify_dose_limits(dose_rate, category);
    let limit_threshold = match category {
        NuclearCategory::NuclearSafety => 20.0,
        NuclearCategory::EnvironmentalProtection => 1.0,
        NuclearCategory::Health => 1.0,
        _ => 20.0,
    };

    let response = RadiationAnalysisResponse {
        dose_rate_svh: dose_rate,
        within_limits,
        category: req.category.clone(),
        limit_threshold,
    };

    HttpResponse::Ok().json(response)
}

/// Endpoint para limpiar cache expirado — usa el cache real del cliente IAEA.
pub async fn clean_cache(client: web::Data<Arc<IaeaDataClient>>) -> impl Responder {
    client.clean_expired_cache().await;
    let stats = client.get_cache_stats().await;
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "Cache cleaned successfully",
        "remaining_entries": stats.total_entries
    }))
}

/// Configurar rutas nucleares base
pub fn configure_nuclear_base_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/status", web::get().to(get_nuclear_status))
        .route("/isotopes/{element}", web::get().to(get_isotopic_data))
        .route(
            "/cross-section/{isotope}",
            web::get().to(get_cross_section_data),
        )
        .route("/publications/{category}", web::get().to(get_publications))
        .route("/climate-protocols", web::get().to(get_climate_protocols))
        .route("/water-protocols", web::get().to(get_water_protocols))
        .route("/verify", web::post().to(verify_nuclear_data))
        .route("/radiation/analyze", web::post().to(analyze_radiation))
        .route("/cache/clean", web::post().to(clean_cache));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_connection_status() {
        let status = ConnectionStatus::Connected;
        assert_eq!(status, ConnectionStatus::Connected);
    }

    #[test]
    fn test_nuclear_integration_status() {
        let status = NuclearIntegrationStatus {
            integration_id: "TEST".to_string(),
            connection_status: ConnectionStatus::Connected,
            connected_apis: vec!["TEST".to_string()],
            last_sync: None,
            cache_stats: CacheStats {
                total_entries: 0,
                cache_ttl_hours: 24,
            },
            iaea_compliance: true,
            version: "1.0.0".to_string(),
        };
        assert!(status.iaea_compliance);
    }
}
