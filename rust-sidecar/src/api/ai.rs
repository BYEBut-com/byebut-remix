//! Local AI REST API endpoints
//!
//! Provides zero-cloud-egress text and risk evaluation.

use actix_web::{web, HttpResponse, Responder, Scope};
use crate::modules::local_ai::{LocalAiClassifier, LocalAiConfig, LocalAiEvaluation};
use serde::Deserialize;
use std::sync::Mutex;

#[derive(Debug, Deserialize)]
pub struct AnalyzeRiskRequest {
    pub text: String,
    pub user_id: Option<String>,
}

pub struct LocalAiState {
    pub classifier: Mutex<LocalAiClassifier>,
}

impl Default for LocalAiState {
    fn default() -> Self {
        Self {
            classifier: Mutex::new(LocalAiClassifier::new(LocalAiConfig::default())),
        }
    }
}

pub async fn analyze_risk(
    state: web::Data<LocalAiState>,
    req: web::Json<AnalyzeRiskRequest>,
) -> impl Responder {
    if req.text.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Text cannot be empty"
        }));
    }

    let classifier = state.classifier.lock().unwrap();
    let evaluation: LocalAiEvaluation = classifier.evaluate(&req.text);

    HttpResponse::Ok().json(evaluation)
}

pub fn ai_routes() -> Scope {
    web::scope("/ai")
        .route("/analyze-risk", web::post().to(analyze_risk))
}
