//! Technology Fusion API - Endpoints para fusiones de tecnología

use actix_web::{web, HttpResponse, Responder};
use serde::Serialize;
use std::sync::Arc;

use crate::modules::technology_fusion_engine::{
    TechnologyFusionEngine,
    TechnologyFusion,
    Niche,
    NicheInsight,
};

/// Response con fusiones detectadas
#[derive(Debug, Serialize)]
pub struct DetectFusionsResponse {
    pub success: bool,
    pub fusions: Vec<TechnologyFusion>,
    pub error: Option<String>,
}

/// Response con insights de nicho
#[derive(Debug, Serialize)]
pub struct NicheInsightResponse {
    pub success: bool,
    pub insight: Option<NicheInsight>,
    pub error: Option<String>,
}

/// Detectar fusiones de tecnología
pub async fn detect_fusions(
    engine: web::Data<Arc<TechnologyFusionEngine>>,
) -> impl Responder {
    let result = engine.detect_fusions();
    
    match result {
        Ok(fusions) => HttpResponse::Ok().json(DetectFusionsResponse {
            success: true,
            fusions,
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(DetectFusionsResponse {
            success: false,
            fusions: vec![],
            error: Some(e),
        }),
    }
}

/// Obtener fusiones generadas
pub async fn get_generated_fusions(
    engine: web::Data<Arc<TechnologyFusionEngine>>,
) -> impl Responder {
    let result = engine.get_generated_fusions();
    
    match result {
        Ok(fusions) => HttpResponse::Ok().json(fusions),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Obtener insights de nicho
pub async fn get_niche_insights(
    engine: web::Data<Arc<TechnologyFusionEngine>>,
    niche: web::Path<String>,
) -> impl Responder {
    let niche_name = niche.into_inner();
    
    let niche_enum = match niche_name.as_str() {
        "family" => Niche::Family,
        "healthcare" => Niche::Healthcare,
        "casino" => Niche::Casino,
        "retail" => Niche::Retail,
        "office" => Niche::Office,
        "school" => Niche::School,
        "enterprise" => Niche::Enterprise,
        "government" => Niche::Government,
        "manufacturing" => Niche::Manufacturing,
        "hospitality" => Niche::Hospitality,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("Invalid niche: {}", niche_name)
            }));
        }
    };
    
    let result = engine.get_niche_insights(niche_enum);
    
    match result {
        Ok(insight) => HttpResponse::Ok().json(NicheInsightResponse {
            success: true,
            insight: Some(insight),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(NicheInsightResponse {
            success: false,
            insight: None,
            error: Some(e),
        }),
    }
}

/// Technology Fusion API routes
pub fn technology_fusion_routes() -> actix_web::Scope {
    web::scope("/api/technology-fusion")
        // Fusion detection endpoints
        .route("/detect", web::post().to(detect_fusions))
        .route("/fusions", web::get().to(get_generated_fusions))
        
        // Niche insights endpoints
        .route("/niche/{niche}", web::get().to(get_niche_insights))
}