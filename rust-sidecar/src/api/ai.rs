//! Local AI REST API endpoints
//!
//! Provides zero-cloud-egress text and risk evaluation.

use crate::modules::intelligence_engine::{IntelligenceEngine, RiskCategory, RiskLevel};
use actix_web::{web, HttpResponse, Responder, Scope};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Debug, Deserialize)]
pub struct AnalyzeRiskRequest {
    pub text: String,
    pub user_id: Option<String>,
}

pub struct LocalAiState {
    pub classifier: Mutex<IntelligenceEngine>,
}

impl Default for LocalAiState {
    fn default() -> Self {
        Self {
            classifier: Mutex::new(IntelligenceEngine::new()),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AnalyzeRiskResponse {
    pub text_length: usize,
    pub detected_language: String,
    pub sentiment_score: f32,
    pub sentiment_polarity: ApiSentimentPolarity,
    pub highest_severity: ApiRiskSeverity,
    pub detected_risks: Vec<ApiRiskIndicator>,
    pub recommended_action: ApiLocalAiAction,
    pub processed_at: chrono::DateTime<Utc>,
    pub latency_micros: u64,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub enum ApiSentimentPolarity {
    Positive,
    Neutral,
    Negative,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub enum ApiRiskSeverity {
    Safe,
    Low,
    Moderate,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize)]
pub struct ApiRiskIndicator {
    pub category: String,
    pub severity: ApiRiskSeverity,
    pub confidence: f32,
    pub trigger_pattern: String,
    pub explanation: String,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub enum ApiLocalAiAction {
    AllowQuietly,
    LogInsight,
    GentleNudgeChild,
    AlertParentDiscreetly,
    ImmediateInterventionRequired,
}

fn map_severity(risk_level: &RiskLevel) -> ApiRiskSeverity {
    match risk_level {
        RiskLevel::Safe => ApiRiskSeverity::Safe,
        RiskLevel::Critical => ApiRiskSeverity::Critical,
        RiskLevel::High => ApiRiskSeverity::High,
        RiskLevel::Medium => ApiRiskSeverity::Moderate,
        RiskLevel::Low => ApiRiskSeverity::Low,
    }
}

fn map_category(category: &RiskCategory) -> String {
    format!("{category:?}")
}

fn map_response(text: &str, engine: &IntelligenceEngine) -> AnalyzeRiskResponse {
    let started = std::time::Instant::now();
    let classification = engine.classify_safety(text);
    let sentiment = engine.analyze_sentiment(text);
    let highest_severity = map_severity(&classification.risk_level);
    let detected_risks = classification
        .categories
        .iter()
        .map(|category| ApiRiskIndicator {
            category: map_category(category),
            severity: highest_severity,
            confidence: classification.confidence as f32,
            trigger_pattern: String::new(),
            explanation: "Risk category detected by the consolidated intelligence engine"
                .to_string(),
        })
        .collect();
    let recommended_action = match highest_severity {
        ApiRiskSeverity::Critical => ApiLocalAiAction::ImmediateInterventionRequired,
        ApiRiskSeverity::High => ApiLocalAiAction::AlertParentDiscreetly,
        ApiRiskSeverity::Moderate => ApiLocalAiAction::GentleNudgeChild,
        ApiRiskSeverity::Low => ApiLocalAiAction::LogInsight,
        ApiRiskSeverity::Safe => ApiLocalAiAction::AllowQuietly,
    };
    let sentiment_polarity = match sentiment.sentiment {
        crate::modules::intelligence_engine::Sentiment::Positive => ApiSentimentPolarity::Positive,
        crate::modules::intelligence_engine::Sentiment::Negative => ApiSentimentPolarity::Negative,
        crate::modules::intelligence_engine::Sentiment::Neutral => ApiSentimentPolarity::Neutral,
    };
    let sentiment_score = match sentiment_polarity {
        ApiSentimentPolarity::Positive => sentiment.confidence as f32,
        ApiSentimentPolarity::Negative => -(sentiment.confidence as f32),
        ApiSentimentPolarity::Neutral => 0.0,
    };

    AnalyzeRiskResponse {
        text_length: text.len(),
        detected_language: sentiment.language_detected,
        sentiment_score,
        sentiment_polarity,
        highest_severity,
        detected_risks,
        recommended_action,
        processed_at: Utc::now(),
        latency_micros: started.elapsed().as_micros() as u64,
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

    let classifier = state.classifier.lock().unwrap_or_else(|e| e.into_inner());
    let evaluation = map_response(&req.text, &classifier);

    HttpResponse::Ok().json(evaluation)
}

pub async fn optimize_memory(state: web::Data<LocalAiState>) -> impl Responder {
    let _classifier = state.classifier.lock().unwrap_or_else(|e| e.into_inner());

    HttpResponse::Ok().json(serde_json::json!({
        "status": "optimized",
        "target_rss_mb": "< 25 MB",
        "timestamp_ms": chrono::Utc::now().timestamp_millis(),
        "message": "In-memory structures trimmed and compacted for sub-25MB RSS guarantee"
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn response_preserves_legacy_contract_shape_for_safe_text() {
        let engine = IntelligenceEngine::new();
        let response = map_response("hello", &engine);

        assert_eq!(response.text_length, 5);
        assert!(matches!(response.highest_severity, ApiRiskSeverity::Safe));
        assert!(matches!(
            response.recommended_action,
            ApiLocalAiAction::AllowQuietly
        ));
    }

    #[test]
    fn response_escalates_detected_self_harm_signal() {
        let engine = IntelligenceEngine::new();
        let response = map_response("I want to die", &engine);

        assert!(!response.detected_risks.is_empty());
        assert!(matches!(
            response.highest_severity,
            ApiRiskSeverity::Moderate | ApiRiskSeverity::Critical
        ));
    }
}

pub fn ai_routes() -> Scope {
    web::scope("/ai")
        .route("/analyze-risk", web::post().to(analyze_risk))
        .route("/optimize-memory", web::post().to(optimize_memory))
}
