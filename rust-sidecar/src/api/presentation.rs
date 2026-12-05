//! Presentation Agent API — wires the previously orphaned
//! `modules/presentation_agent` (RealTimeOrchestrator + engines) to HTTP.
//!
//! Mounted under `/api/v1/presentation` in `main.rs`.
//!
//! The orchestrator coordinates ContextEngine (conversation memory),
//! EmotionalIntelligenceEngine (voice/sentiment/emotion) and
//! PresentationGenerator (slides + speech via local Ollama `byebut-mistral`).
//! Generation quality depends on the local Ollama instance being reachable;
//! slide/speech content is placeholder-grade until the LLM path is exercised.

use crate::modules::presentation_agent::context_engine::{
    CodeKnowledge, ConversationTurn, ProductContext, RelationshipState,
};
use crate::modules::presentation_agent::realtime_orchestrator::{
    OrchestratorAction, RealTimeOrchestrator, SyncMode,
};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;

/// Shared state — the orchestrator is internally Arc'd and all engine
/// methods take `&self`, so a single Arc is enough.
pub struct PresentationState {
    pub orchestrator: Arc<RealTimeOrchestrator>,
}

fn err(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::InternalServerError().json(serde_json::json!({
        "error": "internal_error",
        "message": e.to_string(),
    }))
}

fn bad(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::BadRequest().json(serde_json::json!({
        "error": "bad_request",
        "message": e.to_string(),
    }))
}

fn action_json(a: &OrchestratorAction) -> &'static str {
    match a {
        OrchestratorAction::Continue => "Continue",
        OrchestratorAction::HandoffToAndres => "HandoffToAndres",
        OrchestratorAction::HandoffToAgent => "HandoffToAgent",
        OrchestratorAction::AdjustTone => "AdjustTone",
        OrchestratorAction::NextSlide => "NextSlide",
    }
}

// ─── Orchestrator ───────────────────────────────────────────────────────

#[derive(Deserialize)]
struct StartReq {
    product_name: String,
    audience: String,
}

/// POST /start — begin a presentation session.
#[actix_web::post("/start")]
async fn start(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<StartReq>,
) -> impl Responder {
    match state
        .orchestrator
        .start_presentation(&req.product_name, &req.audience)
        .await
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "started": true,
            "product_name": req.product_name,
            "audience": req.audience,
        })),
        Err(e) => err(e),
    }
}

/// GET /state — current presentation state (speaker, slide, engagement).
#[actix_web::get("/state")]
async fn get_state(state: web::Data<Arc<PresentationState>>) -> impl Responder {
    let s = state.orchestrator.get_state().await;
    HttpResponse::Ok().json(serde_json::json!({
        "current_speaker": format!("{:?}", s.current_speaker),
        "current_slide": s.current_slide,
        "engagement_level": s.engagement_level,
        "emotional_state": {
            "confidence": s.emotional_state.confidence,
            "excitement": s.emotional_state.excitement,
            "skepticism": s.emotional_state.skepticism,
            "confusion": s.emotional_state.confusion,
            "interest": s.emotional_state.interest,
        },
    }))
}

#[derive(Deserialize)]
struct SyncModeReq {
    mode: String,
}

/// POST /sync-mode — set vocal sync mode (andres_leads | agent_leads | hybrid).
#[actix_web::post("/sync-mode")]
async fn set_sync_mode(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<SyncModeReq>,
) -> impl Responder {
    let mode = match req.mode.to_lowercase().as_str() {
        "andres_leads" | "andresleads" => SyncMode::AndresLeads,
        "agent_leads" | "agentleads" => SyncMode::AgentLeads,
        "hybrid" => SyncMode::Hybrid,
        other => {
            return bad(format!(
                "unknown mode '{}'; valid: andres_leads, agent_leads, hybrid",
                other
            ))
        }
    };
    state.orchestrator.set_sync_mode(mode).await;
    HttpResponse::Ok().json(serde_json::json!({ "mode": req.mode }))
}

/// GET /sync-mode — current sync mode is internal; report via state endpoint.
#[actix_web::get("/sync-mode")]
async fn get_sync_mode(state: web::Data<Arc<PresentationState>>) -> impl Responder {
    // SyncCoordinator.mode isn't exposed; return documented default surface.
    let _ = &state.orchestrator;
    HttpResponse::Ok().json(serde_json::json!({
        "note": "sync mode is internal to the orchestrator; set via POST /sync-mode"
    }))
}

/// POST /audio — process an audio chunk (base64) and get the orchestrator action.
#[derive(Deserialize)]
struct AudioReq {
    audio_base64: String,
}

#[actix_web::post("/audio")]
async fn process_audio(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<AudioReq>,
) -> impl Responder {
    let audio = match base64_decode(&req.audio_base64) {
        Ok(a) => a,
        Err(e) => return bad(e),
    };
    match state.orchestrator.process_audio(&audio).await {
        Ok(action) => HttpResponse::Ok().json(serde_json::json!({
            "action": action_json(&action),
        })),
        Err(e) => err(e),
    }
}

// ─── Presentation generation ────────────────────────────────────────────

/// POST /generate — generate slides + speech for a product/audience.
#[actix_web::post("/generate")]
async fn generate(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<StartReq>,
) -> impl Responder {
    match state
        .orchestrator
        .presentation_generator()
        .generate_presentation(&req.product_name, &req.audience)
        .await
    {
        Ok(pres) => HttpResponse::Ok().json(pres),
        Err(e) => err(e),
    }
}

// ─── Emotional intelligence ─────────────────────────────────────────────

#[derive(Deserialize)]
struct TextReq {
    text: String,
}

/// POST /emotion — detect emotion from text.
#[actix_web::post("/emotion")]
async fn detect_emotion(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<TextReq>,
) -> impl Responder {
    match state
        .orchestrator
        .emotional_engine()
        .detect_emotion(&req.text)
        .await
    {
        Ok(emotion) => HttpResponse::Ok().json(serde_json::json!({
            "emotion": format!("{:?}", emotion),
        })),
        Err(e) => err(e),
    }
}

/// POST /sentiment — classify sentiment of a text.
#[actix_web::post("/sentiment")]
async fn classify_sentiment(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<TextReq>,
) -> impl Responder {
    match state
        .orchestrator
        .emotional_engine()
        .classify_sentiment(&req.text)
        .await
    {
        Ok(sentiment) => HttpResponse::Ok().json(serde_json::json!({
            "sentiment": format!("{:?}", sentiment),
        })),
        Err(e) => err(e),
    }
}

/// POST /voice — analyze voice features from raw PCM audio (base64).
#[actix_web::post("/voice")]
async fn analyze_voice(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<AudioReq>,
) -> impl Responder {
    let audio = match base64_decode(&req.audio_base64) {
        Ok(a) => a,
        Err(e) => return bad(e),
    };
    match state
        .orchestrator
        .emotional_engine()
        .analyze_voice(&audio)
        .await
    {
        Ok(v) => HttpResponse::Ok().json(serde_json::json!({
            "pitch": v.pitch,
            "pace": v.pace,
            "volume": v.volume,
            "hesitation_count": v.hesitation_count,
            "confidence": v.confidence,
        })),
        Err(e) => err(e),
    }
}

/// POST /hook — get recommended psychological hook for a detected emotion.
#[derive(Deserialize)]
struct HookReq {
    emotion: String,
}

#[actix_web::post("/hook")]
async fn recommended_hook(
    state: web::Data<Arc<PresentationState>>,
    req: web::Json<HookReq>,
) -> impl Responder {
    use crate::modules::presentation_agent::emotional_engine::Emotion;
    let emotion = match req.emotion.to_lowercase().as_str() {
        "confidence" => Emotion::Confidence,
        "excitement" => Emotion::Excitement,
        "skepticism" => Emotion::Skepticism,
        "confusion" => Emotion::Confusion,
        "interest" => Emotion::Interest,
        other => {
            return bad(format!(
            "unknown emotion '{}'; valid: confidence, excitement, skepticism, confusion, interest",
            other
        ))
        }
    };
    match state
        .orchestrator
        .emotional_engine()
        .get_recommended_hook(&emotion)
        .await
    {
        Ok(hook) => HttpResponse::Ok().json(hook),
        Err(e) => err(e),
    }
}

// ─── Context engine (conversation memory) ───────────────────────────────

/// GET /context/history — conversation history.
#[actix_web::get("/context/history")]
async fn context_history(state: web::Data<Arc<PresentationState>>) -> impl Responder {
    let history = state
        .orchestrator
        .context_engine()
        .get_conversation_history()
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "count": history.len(),
        "history": history,
    }))
}

/// POST /context/turn — append a conversation turn.
#[actix_web::post("/context/turn")]
async fn context_add_turn(
    state: web::Data<Arc<PresentationState>>,
    turn: web::Json<ConversationTurn>,
) -> impl Responder {
    match state
        .orchestrator
        .context_engine()
        .add_conversation_turn(turn.into_inner())
        .await
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "added": true })),
        Err(e) => err(e),
    }
}

/// GET /context/product — current product context.
#[actix_web::get("/context/product")]
async fn context_product(state: web::Data<Arc<PresentationState>>) -> impl Responder {
    HttpResponse::Ok().json(
        state
            .orchestrator
            .context_engine()
            .get_product_context()
            .await,
    )
}

/// POST /context/product — set product context.
#[actix_web::post("/context/product")]
async fn context_set_product(
    state: web::Data<Arc<PresentationState>>,
    ctx: web::Json<ProductContext>,
) -> impl Responder {
    match state
        .orchestrator
        .context_engine()
        .set_product_context(ctx.into_inner())
        .await
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "set": true })),
        Err(e) => err(e),
    }
}

/// GET /context/knowledge — shared code/business knowledge.
#[actix_web::get("/context/knowledge")]
async fn context_knowledge(state: web::Data<Arc<PresentationState>>) -> impl Responder {
    let code = state
        .orchestrator
        .context_engine()
        .get_code_knowledge()
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "code_knowledge_count": code.len(),
        "code_knowledge": code,
    }))
}

/// POST /context/knowledge — add a code knowledge entry.
#[actix_web::post("/context/knowledge")]
async fn context_add_knowledge(
    state: web::Data<Arc<PresentationState>>,
    k: web::Json<CodeKnowledge>,
) -> impl Responder {
    match state
        .orchestrator
        .context_engine()
        .add_code_knowledge(k.into_inner())
        .await
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "added": true })),
        Err(e) => err(e),
    }
}

/// GET /context/relationship — relationship state (trust/rapport/style).
#[actix_web::get("/context/relationship")]
async fn context_relationship(state: web::Data<Arc<PresentationState>>) -> impl Responder {
    HttpResponse::Ok().json(
        state
            .orchestrator
            .context_engine()
            .get_relationship_state()
            .await,
    )
}

/// POST /context/relationship — update relationship state.
#[actix_web::post("/context/relationship")]
async fn context_set_relationship(
    state: web::Data<Arc<PresentationState>>,
    rel: web::Json<RelationshipState>,
) -> impl Responder {
    match state
        .orchestrator
        .context_engine()
        .update_relationship_state(rel.into_inner())
        .await
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "updated": true })),
        Err(e) => err(e),
    }
}

// ─── Helpers ────────────────────────────────────────────────────────────

fn base64_decode(s: &str) -> Result<Vec<u8>, String> {
    use base64::Engine;
    base64::engine::general_purpose::STANDARD
        .decode(s.trim())
        .map_err(|e| format!("invalid base64 audio: {}", e))
}

/// Register all presentation agent routes under the scope they're mounted in.
pub fn configure_presentation_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(start)
        .service(get_state)
        .service(set_sync_mode)
        .service(get_sync_mode)
        .service(process_audio)
        .service(generate)
        .service(detect_emotion)
        .service(classify_sentiment)
        .service(analyze_voice)
        .service(recommended_hook)
        .service(context_history)
        .service(context_add_turn)
        .service(context_product)
        .service(context_set_product)
        .service(context_knowledge)
        .service(context_add_knowledge)
        .service(context_relationship)
        .service(context_set_relationship);
}
