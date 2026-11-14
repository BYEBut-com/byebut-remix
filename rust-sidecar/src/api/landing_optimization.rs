//! Landing Optimization API
//!
//! API endpoints for Phase 2 - Landing Generation Disruption Strategy
//! - DPG optimization for layout parameters
//! - Learning engine for engagement tracking
//! - Copy generation with LLM integration
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{error, info};
use uuid::Uuid;

use crate::modules::content_generation_engine::{ContentGenerationEngine, LandingCopyTone};
use crate::modules::landing_dpg_optimizer::{
    DpgOptimizationResult, LandingDpgOptimizer, LandingLayoutParameters,
};
use crate::modules::landing_generator::AppBlueprint;
use crate::modules::landing_learning_engine::{LandingEngagementMetrics, LandingLearningEngine};

// ============================================================================
// Request/Response Types
// ============================================================================

/// Request to optimize landing layout with DPG
#[derive(Debug, Deserialize, Serialize)]
pub struct OptimizeLayoutRequest {
    pub blueprint: AppBlueprint,
    pub user_intent: Option<String>,
    pub learning_rate: Option<f32>,
    pub iterations: Option<usize>,
}

/// Response with optimized layout parameters
#[derive(Debug, Serialize)]
pub struct OptimizeLayoutResponse {
    pub success: bool,
    pub result: Option<DpgOptimizationResult>,
    pub error: Option<String>,
}

/// Request to generate landing copy
#[derive(Debug, Deserialize, Serialize)]
pub struct GenerateCopyRequest {
    pub app_name: String,
    pub domain: String,
    pub features: Vec<String>,
    pub tone: String, // "professional", "casual", "inspirational", "urgent", "playful"
}

/// Response with generated copy
#[derive(Debug, Serialize)]
pub struct GenerateCopyResponse {
    pub success: bool,
    pub copy: Option<crate::modules::content_generation_engine::LandingCopy>,
    pub error: Option<String>,
}

/// Request to record landing engagement
#[derive(Debug, Deserialize)]
pub struct RecordEngagementRequest {
    pub landing_id: Uuid,
    pub session_id: Uuid,
    pub blueprint: AppBlueprint,
    pub layout_parameters: LandingLayoutParameters,
    pub bsre_prompt: String,
    pub page_views: u64,
    pub unique_visitors: u64,
    pub avg_time_on_page: f64,
    pub bounce_rate: f64,
    pub cta_clicks: u64,
    pub conversions: u64,
    pub avg_scroll_depth: f64,
    pub user_feedback_score: Option<f32>,
}

/// Response for engagement recording
#[derive(Debug, Serialize)]
pub struct RecordEngagementResponse {
    pub success: bool,
    pub error: Option<String>,
}

/// Request to get domain learning patterns
#[derive(Debug, Deserialize)]
pub struct GetDomainPatternRequest {
    pub domain: String,
}

/// Response with domain success pattern
#[derive(Debug, Serialize)]
pub struct GetDomainPatternResponse {
    pub success: bool,
    pub pattern: Option<crate::modules::landing_learning_engine::DomainSuccessPattern>,
    pub error: Option<String>,
}

/// Request to optimize BSRE prompt
#[derive(Debug, Deserialize)]
pub struct OptimizePromptRequest {
    pub domain: String,
    pub prompt: String,
}

/// Response with optimized prompt
#[derive(Debug, Serialize)]
pub struct OptimizePromptResponse {
    pub success: bool,
    pub optimized: Option<crate::modules::landing_learning_engine::OptimizedPrompt>,
    pub error: Option<String>,
}

// ============================================================================
// API Endpoints
// ============================================================================

/// POST /api/v1/landing/optimize/layout
/// Optimize landing layout parameters using DPG
pub async fn optimize_layout(
    req: web::Json<OptimizeLayoutRequest>,
    optimizer: web::Data<Arc<LandingDpgOptimizer>>,
) -> impl Responder {
    info!(
        "[LandingOptimizationAPI] Optimizing layout for: {}",
        req.blueprint.app_name
    );

    let learning_rate = req.learning_rate.unwrap_or(0.01);
    let iterations = req.iterations.unwrap_or(50);

    // Create optimizer with custom parameters
    let mut opt = LandingDpgOptimizer::new(learning_rate, iterations);

    match opt.optimize_layout(&req.blueprint, req.user_intent.as_deref()) {
        Ok(layout_params) => {
            let bsre_params = opt.to_bsre_params(&layout_params);
            let bsre_prompt = opt.generate_bsre_prompt(&req.blueprint, &layout_params);
            let loss_metrics =
                crate::modules::landing_dpg_optimizer::VisualLossMetrics::calculate(&layout_params);

            let result = DpgOptimizationResult {
                layout_parameters: layout_params,
                loss_metrics,
                bsre_params,
                bsre_prompt,
                iterations,
                optimization_time_ms: 0, // TODO: measure actual time
            };

            HttpResponse::Ok().json(OptimizeLayoutResponse {
                success: true,
                result: Some(result),
                error: None,
            })
        }
        Err(e) => {
            error!("[LandingOptimizationAPI] Layout optimization failed: {}", e);
            HttpResponse::InternalServerError().json(OptimizeLayoutResponse {
                success: false,
                result: None,
                error: Some(e),
            })
        }
    }
}

/// POST /api/v1/landing/optimize/copy
/// Generate landing copy using ContentGenerationEngine
pub async fn generate_copy(
    req: web::Json<GenerateCopyRequest>,
    content_engine: web::Data<Arc<ContentGenerationEngine>>,
) -> impl Responder {
    info!(
        "[LandingOptimizationAPI] Generating copy for: {} ({})",
        req.app_name, req.domain
    );

    let tone = match req.tone.to_lowercase().as_str() {
        "professional" => LandingCopyTone::Professional,
        "casual" => LandingCopyTone::Casual,
        "inspirational" => LandingCopyTone::Inspirational,
        "urgent" => LandingCopyTone::Urgent,
        "playful" => LandingCopyTone::Playful,
        _ => LandingCopyTone::Professional,
    };

    match content_engine
        .generate_landing_copy(&req.app_name, &req.domain, &req.features, tone)
        .await
    {
        Ok(copy) => HttpResponse::Ok().json(GenerateCopyResponse {
            success: true,
            copy: Some(copy),
            error: None,
        }),
        Err(e) => {
            error!("[LandingOptimizationAPI] Copy generation failed: {}", e);
            HttpResponse::InternalServerError().json(GenerateCopyResponse {
                success: false,
                copy: None,
                error: Some(e),
            })
        }
    }
}

/// POST /api/v1/landing/learning/engagement
/// Record landing engagement metrics for learning
pub async fn record_engagement(
    req: web::Json<RecordEngagementRequest>,
    learning_engine: web::Data<Arc<LandingLearningEngine>>,
) -> impl Responder {
    info!(
        "[LandingOptimizationAPI] Recording engagement for landing: {}",
        req.landing_id
    );

    let mut metrics = LandingEngagementMetrics {
        landing_id: req.landing_id,
        session_id: req.session_id,
        blueprint: req.blueprint.clone(),
        layout_parameters: req.layout_parameters.clone(),
        bsre_prompt: req.bsre_prompt.clone(),
        generated_at: chrono::Utc::now(),
        page_views: req.page_views,
        unique_visitors: req.unique_visitors,
        avg_time_on_page: req.avg_time_on_page,
        bounce_rate: req.bounce_rate,
        cta_clicks: req.cta_clicks,
        conversions: req.conversions,
        conversion_rate: 0.0, // Will be calculated
        avg_scroll_depth: req.avg_scroll_depth,
        user_feedback_score: req.user_feedback_score,
    };

    metrics.calculate_conversion_rate();

    match learning_engine.record_engagement(metrics).await {
        Ok(_) => HttpResponse::Ok().json(RecordEngagementResponse {
            success: true,
            error: None,
        }),
        Err(e) => {
            error!(
                "[LandingOptimizationAPI] Engagement recording failed: {}",
                e
            );
            HttpResponse::InternalServerError().json(RecordEngagementResponse {
                success: false,
                error: Some(e),
            })
        }
    }
}

/// GET /api/v1/landing/learning/stats
/// Get learning engine statistics
pub async fn get_learning_stats(
    learning_engine: web::Data<Arc<LandingLearningEngine>>,
) -> impl Responder {
    info!("[LandingOptimizationAPI] Getting learning stats");

    let stats = learning_engine.get_learning_stats().await;
    HttpResponse::Ok().json(stats)
}

/// POST /api/v1/landing/learning/domain-pattern
/// Get domain success pattern
pub async fn get_domain_pattern(
    req: web::Json<GetDomainPatternRequest>,
    learning_engine: web::Data<Arc<LandingLearningEngine>>,
) -> impl Responder {
    info!(
        "[LandingOptimizationAPI] Getting domain pattern for: {}",
        req.domain
    );

    match learning_engine.get_domain_pattern(&req.domain).await {
        Some(pattern) => HttpResponse::Ok().json(GetDomainPatternResponse {
            success: true,
            pattern: Some(pattern),
            error: None,
        }),
        None => HttpResponse::NotFound().json(GetDomainPatternResponse {
            success: false,
            pattern: None,
            error: Some("No pattern found for this domain".to_string()),
        }),
    }
}

/// POST /api/v1/landing/learning/optimize-prompt
/// Optimize BSRE prompt based on learning
pub async fn optimize_prompt(
    req: web::Json<OptimizePromptRequest>,
    learning_engine: web::Data<Arc<LandingLearningEngine>>,
) -> impl Responder {
    info!(
        "[LandingOptimizationAPI] Optimizing prompt for domain: {}",
        req.domain
    );

    match learning_engine
        .optimize_bsre_prompt(&req.domain, &req.prompt)
        .await
    {
        Ok(optimized) => HttpResponse::Ok().json(OptimizePromptResponse {
            success: true,
            optimized: Some(optimized),
            error: None,
        }),
        Err(e) => {
            error!("[LandingOptimizationAPI] Prompt optimization failed: {}", e);
            HttpResponse::InternalServerError().json(OptimizePromptResponse {
                success: false,
                optimized: None,
                error: Some(e),
            })
        }
    }
}

/// GET /api/v1/landing/learning/recommended-layout/{domain}
/// Get recommended layout parameters for a domain
pub async fn get_recommended_layout(
    path: web::Path<String>,
    learning_engine: web::Data<Arc<LandingLearningEngine>>,
) -> impl Responder {
    let domain = path.into_inner();
    info!(
        "[LandingOptimizationAPI] Getting recommended layout for: {}",
        domain
    );

    match learning_engine.get_recommended_layout(&domain).await {
        Some(layout) => HttpResponse::Ok().json(layout),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "No recommended layout found for this domain"
        })),
    }
}

// ============================================================================
// Route Configuration
// ============================================================================

pub fn configure_landing_optimization_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/landing")
            .route("/optimize/layout", web::post().to(optimize_layout))
            .route("/optimize/copy", web::post().to(generate_copy))
            .service(
                web::scope("/learning")
                    .route("/engagement", web::post().to(record_engagement))
                    .route("/stats", web::get().to(get_learning_stats))
                    .route("/domain-pattern", web::post().to(get_domain_pattern))
                    .route("/optimize-prompt", web::post().to(optimize_prompt))
                    .route(
                        "/recommended-layout/{domain}",
                        web::get().to(get_recommended_layout),
                    ),
            ),
    );
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_optimize_layout_request_serialization() {
        let req = OptimizeLayoutRequest {
            blueprint: AppBlueprint {
                app_name: "TestApp".to_string(),
                app_type: "saas".to_string(),
                features: vec!["auth".to_string()],
                template: "default".to_string(),
                user_message: "test".to_string(),
            },
            user_intent: Some("professional design".to_string()),
            learning_rate: Some(0.01),
            iterations: Some(50),
        };

        let json = serde_json::to_string(&req);
        assert!(json.is_ok());
    }

    #[test]
    fn test_generate_copy_request_serialization() {
        let req = GenerateCopyRequest {
            app_name: "TestApp".to_string(),
            domain: "saas".to_string(),
            features: vec!["auth".to_string()],
            tone: "professional".to_string(),
        };

        let json = serde_json::to_string(&req);
        assert!(json.is_ok());
    }
}
