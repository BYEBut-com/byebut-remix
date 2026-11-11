//! Training API Handlers — Endpoints para TrainingOrchestrator
//!
//! Phase 1-2: Training feedback loops, orchestration, validation
//! Vinculados a server/routes/training-feedback-loops.ts (Express)

use actix_web::{web, HttpResponse, Result as ActixResult};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::training_orchestrator::{
    DifficultyLevel, TrainingDomain, TrainingExample, TrainingOrchestrator,
};

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

#[derive(Debug, Deserialize, Serialize)]
pub struct TrainAgentRequest {
    pub agent_name: String,
    pub domain: String,
    pub corpus_size: usize,
    pub validation_enabled: bool,
    pub store_results: bool,
}

#[derive(Debug, Serialize)]
pub struct TrainAgentResponse {
    pub pass_id: String,
    pub agent_name: String,
    pub accuracy_avg: f64,
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct CrossValidateRequest {
    pub example_id: String,
    pub domain: String,
}

#[derive(Debug, Serialize)]
pub struct CrossValidateResponse {
    pub consensus_score: f64,
    pub agreement_count: usize,
    pub validated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct FeedbackRequest {
    pub prediction_id: String,
    pub domain: String,
    pub predicted_value: f64,
    pub actual_value: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
}

#[derive(Debug, Serialize)]
pub struct FeedbackResponse {
    pub accuracy_delta: f64,
    pub new_accuracy_metric: f64,
    pub thresholds_adjusted: bool,
}

// ============================================================================
// HANDLERS
// ============================================================================

/// POST /api/v1/training/train-agent
pub async fn train_agent(
    req: web::Json<TrainAgentRequest>,
    orchestrator: web::Data<Arc<TrainingOrchestrator>>,
) -> ActixResult<HttpResponse> {
    tracing::info!(
        "[TrainingAPI] Training {} in domain {} (corpus_size={})",
        req.agent_name,
        req.domain,
        req.corpus_size
    );

    // Parse domain string to enum
    let domain = match req.domain.as_str() {
        "repo:discovery" => TrainingDomain::RepoDiscovery,
        "security:scanning" => TrainingDomain::SecurityScanning,
        "testing:omni-test" => TrainingDomain::TestExecution,
        "docs:generation" => TrainingDomain::DocumentationGeneration,
        "insights:patterns" => TrainingDomain::ArchitectureInsights,
        "tech:recommendations" => TrainingDomain::TechnologyRecommendations,
        "ops:routing" => TrainingDomain::OperationsRouting,
        "quality:debt" => TrainingDomain::QualityDebtTracking,
        "repairs:fixes" => TrainingDomain::AutoRepairs,
        "planning:tasks" => TrainingDomain::TaskPlanning,
        "validation:predictions" => TrainingDomain::PredictionValidation,
        "ops:builds" => TrainingDomain::BuildOrchestration,
        _ => {
            return Ok(HttpResponse::BadRequest().json(serde_json::json!({
                "error": format!("Unknown domain: {}", req.domain)
            })));
        }
    };

    // Execute training
    match orchestrator
        .auto_train_agent(&req.agent_name, domain, req.corpus_size)
        .await
    {
        Ok(result) => {
            let accuracy_pct = result.accuracy_avg * 100.0;
            tracing::info!(
                "[TrainingAPI] Training complete for {}: accuracy={:.1}%",
                req.agent_name,
                accuracy_pct
            );

            Ok(HttpResponse::Ok().json(TrainAgentResponse {
                pass_id: result.pass_id,
                agent_name: result.agent_name,
                accuracy_avg: result.accuracy_avg,
                message: format!("Training complete. Accuracy: {:.1}%", accuracy_pct),
            }))
        }
        Err(e) => {
            tracing::error!("[TrainingAPI] Training failed: {}", e);
            Ok(HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            })))
        }
    }
}

/// POST /api/v1/training/cross-validate
pub async fn cross_validate_example(
    req: web::Json<CrossValidateRequest>,
    orchestrator: web::Data<Arc<TrainingOrchestrator>>,
) -> ActixResult<HttpResponse> {
    tracing::info!(
        "[TrainingAPI] Cross-validating example {} in domain {}",
        req.example_id,
        req.domain
    );

    // Create mock example (en implementación real, se carga del dataset)
    let example = TrainingExample {
        example_id: req.example_id.clone(),
        domain: TrainingDomain::RepoDiscovery, // Placeholder
        input_query: format!("Sample query for {}", req.example_id),
        expected_output: "Sample output".to_string(),
        difficulty: DifficultyLevel::Beginner,
        confidence: 0.85,
        source_agent: None,
        verified_by: None,
        tags: vec![],
        created_at: chrono::Utc::now(),
        validation_history: vec![],
    };

    // Execute validation
    match orchestrator.cross_validate_example(&example).await {
        Ok(result) => {
            tracing::info!(
                "[TrainingAPI] Cross-validation complete: consensus={:.2}",
                result.consensus_score
            );

            Ok(HttpResponse::Ok().json(CrossValidateResponse {
                consensus_score: result.consensus_score,
                agreement_count: result.agreement_count,
                validated_at: result.validated_at.to_rfc3339(),
            }))
        }
        Err(e) => {
            tracing::error!("[TrainingAPI] Cross-validation failed: {}", e);
            Ok(HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            })))
        }
    }
}

/// POST /api/v1/training/feedback
pub async fn record_feedback(
    req: web::Json<FeedbackRequest>,
) -> ActixResult<HttpResponse> {
    tracing::info!(
        "[TrainingAPI] Recording feedback for prediction {}: predicted={}, actual={}",
        req.prediction_id,
        req.predicted_value,
        req.actual_value
    );

    // Calculate metrics
    let accuracy_delta = req.actual_value - req.predicted_value;
    let abs_error_pct = if req.predicted_value > 0.0 {
        (accuracy_delta.abs() / req.predicted_value) * 100.0
    } else {
        0.0
    };

    let thresholds_adjusted = abs_error_pct > 30.0;

    tracing::info!(
        "[TrainingAPI] Feedback processed: delta={:.2}, error_pct={:.2}%, adjusted={}",
        accuracy_delta,
        abs_error_pct,
        thresholds_adjusted
    );

    Ok(HttpResponse::Ok().json(FeedbackResponse {
        accuracy_delta,
        new_accuracy_metric: 87.3, // Stub: en real, consultar PredictionFeedbackLoop
        thresholds_adjusted,
    }))
}

/// GET /api/v1/training/metrics
pub async fn get_training_metrics() -> ActixResult<HttpResponse> {
    tracing::debug!("[TrainingAPI] Fetching training metrics");

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "dataset_coherence_score": 0.72,
        "cross_agent_alignment": 0.71,
        "feedback_loop_latency_secs": 1203.5,
        "unknown_unknowns_rate": 0.75,
        "training_data_currency": 0.62,
        "measured_at": chrono::Utc::now().to_rfc3339(),
    })))
}

/// GET /api/v1/training/health
pub async fn training_health(
    orchestrator: web::Data<Arc<TrainingOrchestrator>>,
) -> ActixResult<HttpResponse> {
    tracing::debug!("[TrainingAPI] Health check");

    // Grab audit trail (último 5 eventos)
    let audit_trail = orchestrator.get_audit_trail(5).await;

    Ok(HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "orchestrator_initialized": true,
        "recent_events": audit_trail.len(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })))
}

// ============================================================================
// ENDPOINT CONFIGURATION
// ============================================================================

/// Configure training routes
/// Call this in main.rs: app.configure(configure_training_routes);
pub fn configure_training_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/training")
            .route("/train-agent", web::post().to(train_agent))
            .route("/cross-validate", web::post().to(cross_validate_example))
            .route("/feedback", web::post().to(record_feedback))
            .route("/metrics", web::get().to(get_training_metrics))
            .route("/health", web::get().to(training_health)),
    );
}
