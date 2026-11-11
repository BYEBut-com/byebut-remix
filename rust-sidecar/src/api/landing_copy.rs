//! Landing Copy API
//!
//! Endpoints para generar copywriting de landing pages con LLM.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

use crate::modules::landing_copy_generator::{
    GenerationMethod, LandingCopyGenerator, LandingCopyRequest, LandingCopyResult,
};
use crate::modules::content_generation_engine::LandingCopyTone;

/// Request para generar landing copy
#[derive(Debug, Deserialize)]
pub struct GenerateCopyRequest {
    pub app_name: String,
    pub app_type: String,
    pub features: Vec<String>,
    pub template: String,
    pub user_message: String,
    pub tone: String, // "professional", "casual", "inspirational", "urgent", "playful"
    pub target_audience: String,
    pub use_llm: Option<bool>,
    pub language: Option<String>,
}

/// Response con copy generado
#[derive(Debug, Serialize)]
pub struct GenerateCopyResponse {
    pub success: bool,
    pub copy_result: Option<LandingCopyResult>,
    pub generation_time_ms: u64,
    pub error: Option<String>,
}

/// Generar landing copy
pub async fn generate_landing_copy(
    generator: web::Data<LandingCopyGenerator>,
    req: web::Json<GenerateCopyRequest>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    // Parse tone
    let tone = match req_data.tone.as_str() {
        "professional" => LandingCopyTone::Professional,
        "casual" => LandingCopyTone::Casual,
        "inspirational" => LandingCopyTone::Inspirational,
        "urgent" => LandingCopyTone::Urgent,
        "playful" => LandingCopyTone::Playful,
        _ => LandingCopyTone::Professional,
    };

    // Create blueprint
    let blueprint = crate::modules::landing_generator::AppBlueprint {
        app_name: req_data.app_name.clone(),
        app_type: req_data.app_type.clone(),
        features: req_data.features.clone(),
        template: req_data.template.clone(),
        user_message: req_data.user_message.clone(),
    };

    // Create copy request
    let copy_request = LandingCopyRequest {
        blueprint,
        tone,
        target_audience: req_data.target_audience,
        use_llm: req_data.use_llm.unwrap_or(false),
        language: req_data.language.unwrap_or("es".to_string()),
    };

    // Generate copy
    match generator.generate_copy(copy_request).await {
        Ok(copy_result) => HttpResponse::Ok().json(GenerateCopyResponse {
            success: true,
            copy_result: Some(copy_result),
            generation_time_ms: start.elapsed().as_millis() as u64,
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(GenerateCopyResponse {
            success: false,
            copy_result: None,
            generation_time_ms: start.elapsed().as_millis() as u64,
            error: Some(e),
        }),
    }
}

/// Landing Copy API routes
pub fn landing_copy_routes() -> actix_web::Scope {
    web::scope("/api/v1/landing/copy")
        .route("/generate", web::post().to(generate_landing_copy))
}
