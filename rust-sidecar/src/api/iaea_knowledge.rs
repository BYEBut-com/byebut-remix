//! IAEA Knowledge API Endpoints
//!
//! Endpoints para el IAEA Knowledge Scraper (IKS)
//! Fase 6: Implementación completa

use crate::modules::iaea_knowledge_scraper::{IaeaKnowledgeScraper, NuclearDataSource};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

/// Scrapping de publicaciones request
#[derive(Debug, Deserialize)]
pub struct ScrapPublicationsRequest {
    pub category: String,
}

/// Extracción de protocolos request
#[derive(Debug, Deserialize)]
pub struct ExtractProtocolsRequest {
    pub category: String,
}

/// Sincronización con base de datos request
#[derive(Debug, Deserialize)]
pub struct SyncDatabaseRequest {
    pub source: String,
}

/// Endpoint para scrapping de publicaciones IAEA
pub async fn scrap_publications(req: web::Json<ScrapPublicationsRequest>) -> impl Responder {
    let iks = IaeaKnowledgeScraper::default();

    match iks.scrap_iaea_publications(&req.category).await {
        Ok(publications) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "category": req.category,
            "publications_extracted": publications.len(),
            "publications": publications
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para extracción de protocolos nucleares
pub async fn extract_protocols(req: web::Json<ExtractProtocolsRequest>) -> impl Responder {
    let iks = IaeaKnowledgeScraper::default();

    match iks.extract_nuclear_protocols(&req.category).await {
        Ok(protocols) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "category": req.category,
            "protocols_extracted": protocols.len(),
            "protocols": protocols
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para sincronización con bases de datos IAEA
pub async fn sync_database(req: web::Json<SyncDatabaseRequest>) -> impl Responder {
    let iks = IaeaKnowledgeScraper::default();

    let source = match req.source.as_str() {
        "endf" => NuclearDataSource::ENDF,
        "nndc" => NuclearDataSource::NNDC,
        "inis" => NuclearDataSource::INIS,
        "iaea_climate" => NuclearDataSource::IaeaClimate,
        "iaea_water" => NuclearDataSource::IaeaWater,
        "iaea_safety" => NuclearDataSource::IaeaSafety,
        _ => NuclearDataSource::ENDF,
    };

    match iks.sync_iaea_database(source).await {
        Ok(sync_data) => HttpResponse::Ok().json(sync_data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "message": e
        })),
    }
}

/// Endpoint para obtener publicaciones cacheadas
pub async fn get_cached_publications(
    query: web::Query<ScrapPublicationsRequest>,
) -> impl Responder {
    let iks = IaeaKnowledgeScraper::default();

    match iks.get_cached_publications(&query.category).await {
        Some(publications) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "category": query.category,
            "publications": publications
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "status": "error",
            "message": "No cached publications found for this category"
        })),
    }
}

/// Endpoint para obtener protocolos cacheados
pub async fn get_cached_protocols(query: web::Query<ExtractProtocolsRequest>) -> impl Responder {
    let iks = IaeaKnowledgeScraper::default();

    match iks.get_cached_protocols(&query.category).await {
        Some(protocols) => HttpResponse::Ok().json(serde_json::json!({
            "status": "success",
            "category": query.category,
            "protocols": protocols
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "status": "error",
            "message": "No cached protocols found for this category"
        })),
    }
}

/// Endpoint para obtener historial de sincronización
pub async fn get_sync_history() -> impl Responder {
    let iks = IaeaKnowledgeScraper::default();
    let history = iks.get_sync_history().await;

    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "total_syncs": history.len(),
        "sync_history": history
    }))
}

/// Configurar rutas de conocimiento IAEA
pub fn configure_iaea_knowledge_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/scrap-publications", web::post().to(scrap_publications))
        .route("/extract-protocols", web::post().to(extract_protocols))
        .route("/sync-database", web::post().to(sync_database))
        .route(
            "/cached-publications",
            web::get().to(get_cached_publications),
        )
        .route("/cached-protocols", web::get().to(get_cached_protocols))
        .route("/sync-history", web::get().to(get_sync_history));
}
