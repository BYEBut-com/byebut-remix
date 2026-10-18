//! Interactive Training Bot API
//!
//! API REST para entrenar al bot desde cualquier IDE (Bot, AntiGravity, Kiro, VS Code)
//!
//! El flujo:
//! 1. Devin configura: POST /api/v1/training/start-session
//! 2. Bot pregunta a Devin: GET /api/v1/training/question
//! 3. Devin responde: POST /api/v1/training/response
//! 4. Bot aprende automáticamente
//! 5. Repetir hasta completar sesión
//! 6. Bot genera código: POST /api/v1/training/generate-code

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use crate::modules::interactive_training_bot::{
    InteractiveTrainingBot, TrainingBotConfig, TrainingResponse,
};

/// Iniciar sesión de entrenamiento
#[derive(Debug, Deserialize)]
pub struct StartSessionRequest {
    pub domain: String,
    pub depth_level: Option<u8>,
    pub topics: Vec<String>,
    pub questions_per_session: Option<usize>,
}

/// Obtener siguiente pregunta
#[derive(Debug, Serialize)]
pub struct QuestionResponse {
    pub question_id: String,
    pub topic: String,
    pub question: String,
    pub context: Option<String>,
    pub difficulty: u8,
    pub code_template: Option<String>,
}

/// Enviar respuesta de entrenamiento
#[derive(Debug, Deserialize)]
pub struct SubmitResponseRequest {
    pub question_id: String,
    pub answer: String,
    pub code: Option<String>,
    pub explanation: String,
    pub concepts_covered: Vec<String>,
    pub confidence: f64,
}

/// Generar código desde conocimiento entrenado
#[derive(Debug, Deserialize)]
pub struct GenerateCodeRequest {
    pub prompt: String,
}

/// Iniciar sesión de entrenamiento
pub async fn start_session(
    _bot: web::Data<Arc<InteractiveTrainingBot>>,
    req: web::Json<StartSessionRequest>,
) -> HttpResponse {
    tracing::info!("[Training API] Starting session for domain: {}", req.domain);

    let config = TrainingBotConfig {
        domain: req.domain.clone(),
        depth_level: req.depth_level.unwrap_or(3),
        questions_per_session: req.questions_per_session.unwrap_or(10),
        auto_write_code: true,
        self_validate: true,
        knowledge_base_path: format!("./data/training_knowledge/{}", req.domain),
    };

    // Recrear bot con nueva config
    let new_bot = Arc::new(InteractiveTrainingBot::new(config));

    match new_bot.start_session(req.topics.clone()).await {
        Ok(session_id) => {
            HttpResponse::Ok().json(serde_json::json!({
                "session_id": session_id,
                "message": "Training session started",
                "domain": req.domain,
                "topics": req.topics,
            }))
        }
        Err(e) => {
            tracing::error!("[Training API] Failed to start session: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

/// Obtener siguiente pregunta (bot pregunta a Devin)
pub async fn get_question(
    bot: web::Data<Arc<InteractiveTrainingBot>>,
) -> HttpResponse {
    tracing::info!("[Training API] Getting next question");

    match bot.get_next_question().await {
        Ok(question) => {
            HttpResponse::Ok().json(QuestionResponse {
                question_id: question.id,
                topic: question.topic,
                question: question.question,
                context: question.context,
                difficulty: question.difficulty,
                code_template: question.code_template,
            })
        }
        Err(e) => {
            if e == "Session completed" {
                HttpResponse::Ok().json(serde_json::json!({
                    "message": "Training session completed",
                    "status": "completed"
                }))
            } else {
                tracing::error!("[Training API] Failed to get question: {}", e);
                HttpResponse::InternalServerError().json(serde_json::json!({
                    "error": e
                }))
            }
        }
    }
}

/// Enviar respuesta de Devin (bot aprende)
pub async fn submit_response(
    bot: web::Data<Arc<InteractiveTrainingBot>>,
    req: web::Json<SubmitResponseRequest>,
) -> HttpResponse {
    tracing::info!("[Training API] Processing response from Devin for question: {}", req.question_id);

    let response = TrainingResponse {
        question_id: req.question_id.clone(),
        answer: req.answer.clone(),
        code: req.code.clone(),
        explanation: req.explanation.clone(),
        concepts_covered: req.concepts_covered.clone(),
        confidence: req.confidence,
        timestamp: chrono::Utc::now(),
    };

    match bot.process_response(response).await {
        Ok(_) => {
            HttpResponse::Ok().json(serde_json::json!({
                "message": "Response processed and learned",
                "question_id": req.question_id,
                "confidence": req.confidence,
            }))
        }
        Err(e) => {
            tracing::error!("[Training API] Failed to process response: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

/// Generar código desde conocimiento entrenado
pub async fn generate_code(
    bot: web::Data<Arc<InteractiveTrainingBot>>,
    req: web::Json<GenerateCodeRequest>,
) -> HttpResponse {
    tracing::info!("[Training API] Generating code from trained knowledge for: {}", req.prompt);

    match bot.generate_code(&req.prompt).await {
        Ok(code) => {
            HttpResponse::Ok().json(serde_json::json!({
                "code": code,
                "source": "trained_knowledge",
                "prompt": req.prompt,
            }))
        }
        Err(e) => {
            tracing::error!("[Training API] Failed to generate code: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e
            }))
        }
    }
}

/// Obtener estadísticas de entrenamiento
pub async fn get_stats(
    bot: web::Data<Arc<InteractiveTrainingBot>>,
) -> HttpResponse {
    tracing::info!("[Training API] Getting training stats");

    let stats = bot.get_training_stats().await;

    HttpResponse::Ok().json(serde_json::json!({
        "total_concepts_learned": stats.total_concepts_learned,
        "total_code_patterns": stats.total_code_patterns,
        "session_progress": stats.session_progress,
        "knowledge_coverage": stats.knowledge_coverage,
    }))
}

/// Configurar rutas de Interactive Training Bot
pub fn configure_training_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .service(
            web::resource("/api/v1/training/start-session")
                .route(web::post().to(start_session))
        )
        .service(
            web::resource("/api/v1/training/question")
                .route(web::get().to(get_question))
        )
        .service(
            web::resource("/api/v1/training/response")
                .route(web::post().to(submit_response))
        )
        .service(
            web::resource("/api/v1/training/generate-code")
                .route(web::post().to(generate_code))
        )
        .service(
            web::resource("/api/v1/training/stats")
                .route(web::get().to(get_stats))
        );
}
