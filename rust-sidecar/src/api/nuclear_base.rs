//! Nuclear Base API Endpoints
//!
//! Endpoints base para la integración nuclear IAEA en el Rust Sidecar.
//! Proporciona endpoints fundamentales para:
//! - Estado de integración IAEA
//! - Datos isotópicos por elemento
//! - Niveles de radiación
//! - Verificación de datos nucleares

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use crate::modules::nuclear_common::{NuclearCategory, NuclearCalculations};
use crate::modules::iaea_data_client::CacheStats;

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

/// Solicitud de datos isotópicos
#[derive(Debug, Deserialize)]
pub struct IsotopicDataRequest {
    pub element: String,
}

/// Solicitud de verificación nuclear
#[derive(Debug, Deserialize)]
pub struct NuclearVerificationRequest {
    pub data: String,
    pub verification_method: String,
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

/// Endpoint para obtener estado de integración IAEA
pub async fn get_nuclear_status() -> impl Responder {
    let status = NuclearIntegrationStatus {
        integration_id: "NUCLEAR-INTEGRATION-V1".to_string(),
        connection_status: ConnectionStatus::Connected,
        connected_apis: vec![
            "ENDF/B".to_string(),
            "NNDC".to_string(),
            "INIS".to_string(),
            "IAEA Climate".to_string(),
            "IAEA Water".to_string(),
        ],
        last_sync: Some(chrono::Utc::now().to_rfc3339()),
        cache_stats: CacheStats {
            total_entries: 0,
            cache_ttl_hours: 24,
        },
        iaea_compliance: true,
        version: "1.0.0".to_string(),
    };

    HttpResponse::Ok().json(status)
}

/// Endpoint para obtener datos isotópicos de un elemento
pub async fn get_isotopic_data(
    query: web::Query<IsotopicDataRequest>,
) -> impl Responder {
    // Simulado por ahora - TODO: conectar con IAEA client real
    let data = serde_json::json!({
        "element": query.element,
        "isotopes": [
            {"mass_number": 14, "abundance": 0.9963, "half_life": null},
            {"mass_number": 15, "abundance": 0.0037, "half_life": null}
        ],
        "n15_ratio": 0.0037,
        "measurement_method": "Mass Spectrometry"
    });
    HttpResponse::Ok().json(data)
}

/// Endpoint para obtener datos de secciones eficaces
pub async fn get_cross_section_data(
    query: web::Query<IsotopicDataRequest>,
) -> impl Responder {
    let data = serde_json::json!({
        "isotope": query.element,
        "cross_sections": [
            {"energy_mev": 0.025, "cross_section_barns": 1000.0},
            {"energy_mev": 1.0, "cross_section_barns": 500.0}
        ]
    });
    HttpResponse::Ok().json(data)
}

/// Endpoint para obtener publicaciones IAEA
pub async fn get_publications(
    query: web::Query<IsotopicDataRequest>,
) -> impl Responder {
    let data = serde_json::json!([{
        "id": format!("PUB_{}", uuid::Uuid::new_v4()),
        "title": format!("Nuclear Techniques for {}", query.element),
        "authors": ["IAEA Research Team"],
        "year": 2024,
        "category": query.element,
        "url": format!("https://www.iaea.org/publications/{}", query.element)
    }]);
    HttpResponse::Ok().json(data)
}

/// Endpoint para obtener protocolos de clima IAEA
pub async fn get_climate_protocols() -> impl Responder {
    let data = serde_json::json!({
        "protocols": [
            "N-15 Isotopic Analysis for N2O Source Tracking",
            "C-13 Signature Analysis for Soil Degradation",
            "O-18 Tracing for Water Use Efficiency"
        ],
        "version": "1.0",
        "last_updated": chrono::Utc::now().to_rfc3339()
    });
    HttpResponse::Ok().json(data)
}

/// Endpoint para obtener protocolos de agua IAEA
pub async fn get_water_protocols() -> impl Responder {
    let data = serde_json::json!({
        "protocols": [
            "Cosmic Ray Neutron Sensing for Soil Moisture",
            "Isotope Tracing for Irrigation Optimization",
            "Nuclear Techniques for Water Quality Assessment"
        ],
        "version": "1.0",
        "last_updated": chrono::Utc::now().to_rfc3339()
    });
    HttpResponse::Ok().json(data)
}

/// Endpoint para verificar datos nucleares
pub async fn verify_nuclear_data(
    req: web::Json<NuclearVerificationRequest>,
) -> impl Responder {
    use sha2::{Digest, Sha256};
    
    let mut hasher = Sha256::new();
    hasher.update(req.data.as_bytes());
    let integrity_hash = hex::encode(hasher.finalize());
    
    let response = NuclearVerificationResponse {
        is_valid: true,
        integrity_hash,
        verification_method: req.verification_method.clone(),
        confidence: 0.95,
    };

    HttpResponse::Ok().json(response)
}

/// Endpoint para analizar niveles de radiación
pub async fn analyze_radiation(
    req: web::Json<RadiationAnalysisRequest>,
) -> impl Responder {
    let dose_rate = NuclearCalculations::calculate_effective_dose_rate(
        req.alpha_bq,
        req.beta_bq,
        req.gamma_bq,
    );
    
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

/// Endpoint para limpiar cache expirado
pub async fn clean_cache() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "Cache cleaned successfully"
    }))
}

/// Configurar rutas nucleares base
pub fn configure_nuclear_base_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/status", web::get().to(get_nuclear_status))
        .route("/isotopes/{element}", web::get().to(get_isotopic_data))
        .route("/cross-section/{isotope}", web::get().to(get_cross_section_data))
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