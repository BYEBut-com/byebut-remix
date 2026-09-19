//! Content Generation API - Endpoints para generación de contenido

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::content_generation_engine::{
    ContentGenerationEngine,
    ContentIdea,
    Platform,
    ContentTone,
    TargetAudience,
    Trend,
};

/// Request para generar contenido
#[derive(Debug, Deserialize)]
pub struct GenerateContentRequest {
    pub platform: Platform,
    pub topic: String,
    pub target_audience: TargetAudience,
    pub tone: ContentTone,
}

/// Response con idea de contenido
#[derive(Debug, Serialize)]
pub struct GenerateContentResponse {
    pub success: bool,
    pub content_idea: Option<ContentIdea>,
    pub error: Option<String>,
}

/// Request para detectar trend
#[derive(Debug, Deserialize)]
pub struct DetectTrendRequest {
    pub platform: Platform,
    pub trend_name: String,
}

/// Response con trend detectado
#[derive(Debug, Serialize)]
pub struct DetectTrendResponse {
    pub success: bool,
    pub trend: Option<Trend>,
    pub error: Option<String>,
}

/// Request para contenido basado en trend
#[derive(Debug, Deserialize)]
pub struct GenerateTrendContentRequest {
    pub trend_id: Uuid,
    pub target_audience: TargetAudience,
    pub tone: ContentTone,
}

/// Request para registrar contenido posteado
#[derive(Debug, Deserialize)]
pub struct RegisterContentPostedRequest {
    pub content_idea_id: Uuid,
    pub actual_engagement: f64,
    pub actual_conversion: f64,
    pub feedback: Option<String>,
}

/// Generar idea de contenido
pub async fn generate_content(
    engine: web::Data<Arc<ContentGenerationEngine>>,
    request: web::Json<GenerateContentRequest>,
) -> impl Responder {
    let result = engine.generate_content_idea(
        request.platform.clone(),
        request.topic.clone(),
        request.target_audience.clone(),
        request.tone.clone(),
    ).await;
    
    match result {
        Ok(content_idea) => HttpResponse::Ok().json(GenerateContentResponse {
            success: true,
            content_idea: Some(content_idea),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(GenerateContentResponse {
            success: false,
            content_idea: None,
            error: Some(e),
        }),
    }
}

/// Detectar trend
pub async fn detect_trend(
    engine: web::Data<Arc<ContentGenerationEngine>>,
    request: web::Json<DetectTrendRequest>,
) -> impl Responder {
    let result = engine.detect_trend(request.platform.clone(), request.trend_name.clone());
    
    match result {
        Ok(trend) => HttpResponse::Ok().json(DetectTrendResponse {
            success: true,
            trend: Some(trend),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(DetectTrendResponse {
            success: false,
            trend: None,
            error: Some(e),
        }),
    }
}

/// Generar contenido basado en trend
pub async fn generate_trend_content(
    engine: web::Data<Arc<ContentGenerationEngine>>,
    request: web::Json<GenerateTrendContentRequest>,
) -> impl Responder {
    let result = engine.generate_trend_content(
        request.trend_id,
        request.target_audience.clone(),
        request.tone.clone(),
    ).await;
    
    match result {
        Ok(content_idea) => HttpResponse::Ok().json(GenerateContentResponse {
            success: true,
            content_idea: Some(content_idea),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(GenerateContentResponse {
            success: false,
            content_idea: None,
            error: Some(e),
        }),
    }
}

/// Obtener trends activos
pub async fn get_active_trends(
    engine: web::Data<Arc<ContentGenerationEngine>>,
) -> impl Responder {
    let result = engine.get_active_trends();
    
    match result {
        Ok(trends) => HttpResponse::Ok().json(trends),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Registrar contenido posteado
pub async fn register_content_posted(
    engine: web::Data<Arc<ContentGenerationEngine>>,
    request: web::Json<RegisterContentPostedRequest>,
) -> impl Responder {
    let result = engine.register_content_posted(
        request.content_idea_id,
        request.actual_engagement,
        request.actual_conversion,
        request.feedback.clone(),
    );
    
    match result {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "success": true
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Obtener historial de contenido
pub async fn get_content_history(
    engine: web::Data<Arc<ContentGenerationEngine>>,
) -> impl Responder {
    let result = engine.get_content_history();
    
    match result {
        Ok(history) => HttpResponse::Ok().json(history),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Content Generation API routes
pub fn content_generation_routes() -> actix_web::Scope {
    web::scope("/api/content-generation")
        // Content generation endpoints
        .route("/generate", web::post().to(generate_content))
        .route("/trend-content", web::post().to(generate_trend_content))
        
        // Trend detection endpoints
        .route("/detect-trend", web::post().to(detect_trend))
        .route("/trends", web::get().to(get_active_trends))
        
        // History and learning endpoints
        .route("/register-posted", web::post().to(register_content_posted))
        .route("/history", web::get().to(get_content_history))
}