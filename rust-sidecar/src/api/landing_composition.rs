//! Landing Composition API
//!
//! Endpoints para renderizar HTML/CSS/JS desde LandingSpec.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

use crate::modules::landing_composition_engine::{
    LandingCompositionEngine, OutputFormat, RenderConfig, RenderedLanding,
};
use crate::modules::landing_generator::{AppBlueprint, LandingGenerator};

/// Request para renderizar landing
#[derive(Debug, Deserialize)]
pub struct RenderLandingRequest {
    pub app_name: String,
    pub app_type: String,
    pub features: Vec<String>,
    pub template: String,
    pub user_message: String,
    pub output_format: Option<String>, // "single_html", "separated", "react_jsx"
    pub include_tailwind: Option<bool>,
    pub include_custom_css: Option<bool>,
    pub include_js: Option<bool>,
}

/// Response con landing renderizada
#[derive(Debug, Serialize)]
pub struct RenderLandingResponse {
    pub success: bool,
    pub rendered: Option<RenderedLanding>,
    pub render_time_ms: u64,
    pub error: Option<String>,
}

/// Renderizar landing page desde AppBlueprint
pub async fn render_landing(
    generator: web::Data<LandingGenerator>,
    req: web::Json<RenderLandingRequest>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let req_data = req.into_inner();

    // Create AppBlueprint
    let blueprint = AppBlueprint {
        app_name: req_data.app_name.clone(),
        app_type: req_data.app_type.clone(),
        features: req_data.features.clone(),
        template: req_data.template.clone(),
        user_message: req_data.user_message.clone(),
    };

    // Generate landing spec
    let spec = generator.generate_from_blueprint(&blueprint);

    // Parse output format
    let output_format = match req_data.output_format.as_deref() {
        Some("separated") => OutputFormat::Separated,
        Some("react_jsx") => OutputFormat::ReactJSX,
        _ => OutputFormat::SingleHTML,
    };

    // Create render config
    let config = RenderConfig {
        responsive: true,
        include_tailwind: req_data.include_tailwind.unwrap_or(true),
        include_custom_css: req_data.include_custom_css.unwrap_or(true),
        include_js: req_data.include_js.unwrap_or(true),
        output_format,
    };

    // Render landing
    let engine = LandingCompositionEngine::new(config);
    let rendered = engine.render(&spec);

    HttpResponse::Ok().json(RenderLandingResponse {
        success: true,
        rendered: Some(rendered),
        render_time_ms: start.elapsed().as_millis() as u64,
        error: None,
    })
}

/// Landing Composition API routes
pub fn landing_composition_routes() -> actix_web::Scope {
    web::scope("/api/v1/landing/composition")
        .route("/render", web::post().to(render_landing))
}
