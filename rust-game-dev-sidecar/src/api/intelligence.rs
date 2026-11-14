//! Intelligence API — endpoints LLM para game dev
//!
//!   POST /api/v1/game-dev/design        → GameDesigner (GDD via Ollama)
//!   POST /api/v1/game-dev/translate     → CodeTranslator (C#/C++/GDScript)
//!   POST /api/v1/game-dev/consistency   → CharacterConsistency (heurística)
//!
//! Cada request exitoso graba un GameLearningEvent en el engine compartido.
//!
//! Performance:
//! - `"fast": true` en el body → modelo chico (BYEBUT_GAME_DEV_FAST_MODEL,
//!   default qwen2.5:1.5b-instruct) para drafts rápidos.
//! - Respuestas `source: "ollama:*"` se cachean en memoria por hash del
//!   request (LlmCache) — requests idénticos responden en ~0ms.

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Instant;

use crate::api::history::HistoryStore;
use crate::modules::character_consistency::{
    CharacterConsistency, ConsistencyCheckRequest,
};
use crate::modules::code_translator::{CodeTranslator, CodeTranslationRequest};
use crate::modules::game_designer::{GameDesigner, GameDesignRequest};
use crate::modules::game_learning_engine::{
    GameLearningDomain, GameLearningEngine, GameLearningEvent,
};
use crate::modules::llm_cache::{extract_source, key_for, LlmCache};
use crate::modules::palette_scorer;

#[derive(Debug, Deserialize, Serialize)]
pub struct DesignBody {
    pub prompt: String,
    pub genre: String,
    pub platform: String,
    pub target_audience: String,
    #[serde(default)]
    pub fast: bool,
    /// Asset-aware prompting: strings descriptivos de assets ya generados
    /// (ej. "pixel art shield (asset_id: d20f4057, res://byebut_assets/d20f4057.png)").
    /// Se inyectan en el prompt LLM para que el código referencie assets reales.
    #[serde(default)]
    pub asset_context: Option<Vec<String>>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct TranslateBody {
    pub source_code: String,
    pub source_language: String,
    pub target_language: String,
    pub context: String,
    #[serde(default)]
    pub fast: bool,
    /// Asset-aware prompting: ver `DesignBody::asset_context`.
    #[serde(default)]
    pub asset_context: Option<Vec<String>>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct ConsistencyBody {
    pub frames_data: Vec<u8>,
    pub frame_count: u32,
    pub width: u32,
    pub height: u32,
}

async fn record(
    engine: &GameLearningEngine,
    domain: GameLearningDomain,
    task_id: String,
    summary: Option<String>,
    elapsed_ms: u64,
    success: bool,
    quality_score: Option<f64>,
) {
    engine
        .record_event(GameLearningEvent {
            domain,
            task_id,
            summary,
            execution_time_ms: elapsed_ms,
            success,
            quality_score,
            user_feedback: None,
            learned_at: chrono::Utc::now(),
        })
        .await;
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        format!("{}…", s.chars().take(max).collect::<String>())
    }
}

/// Lookup en cache; si pega, devuelve la respuesta JSON con `"cached": true`.
fn cache_hit(cache: &LlmCache, key: u64) -> Option<HttpResponse> {
    let json = cache.get(key)?;
    if let Ok(mut v) = serde_json::from_str::<serde_json::Value>(&json) {
        if let Some(obj) = v.as_object_mut() {
            obj.insert("cached".to_string(), serde_json::Value::Bool(true));
        }
        return Some(HttpResponse::Ok().json(v));
    }
    Some(HttpResponse::Ok().content_type("application/json").body(json))
}

#[derive(Debug, Deserialize)]
pub struct PaletteBody {
    pub image_a_base64: String,
    pub image_b_base64: String,
}

/// Helper: registra la generación en el historial (response_text completo
/// para respuestas chicas de texto; nunca asset_data).
fn record_history(
    history: &HistoryStore,
    entry_type: &str,
    summary: &str,
    request: serde_json::Value,
    response: Option<serde_json::Value>,
    ok: bool,
) {
    let response_text = response.map(|v| v.to_string());
    let response_size_bytes = response_text
        .as_ref()
        .map(|s| s.len() as u64)
        .unwrap_or(0);
    history.record(
        entry_type,
        summary,
        request,
        response_size_bytes,
        ok,
        response_text,
        None,
    );
}

/// Guarda en cache solo respuestas originadas en Ollama (nunca fallbacks).
fn cache_store(cache: &LlmCache, key: u64, response: &impl serde::Serialize) {
    if let Ok(json) = serde_json::to_string(response) {
        if let Some(source) = extract_source(&json) {
            cache.put(key, json, &source);
        }
    }
}

pub async fn generate_design(
    body: web::Json<DesignBody>,
    engine: web::Data<Arc<GameLearningEngine>>,
    cache: web::Data<Arc<LlmCache>>,
    history: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    let cache_key = key_for("design", &*body);
    if let Some(hit) = cache_hit(&cache, cache_key) {
        return hit;
    }

    let designer = GameDesigner::new(body.fast);
    let task_id = uuid::Uuid::new_v4().to_string();
    let start = Instant::now();

    let request = GameDesignRequest {
        prompt: body.prompt.clone(),
        genre: body.genre.clone(),
        platform: body.platform.clone(),
        target_audience: body.target_audience.clone(),
        asset_context: body.asset_context.clone(),
    };

    let summary = Some(format!(
        "GDD design: {} — género {}, plataforma {}, audiencia {}",
        truncate(&body.prompt, 160),
        body.genre,
        body.platform,
        body.target_audience
    ));

    match designer.generate_design(request).await {
        Ok(resp) => {
            let elapsed = start.elapsed().as_millis() as u64;
            cache_store(&cache, cache_key, &resp);
            record(
                &engine,
                GameLearningDomain::GameDesign,
                task_id,
                summary.clone(),
                elapsed,
                true,
                Some(if resp.degraded.is_some() { 50.0 } else { 85.0 }),
            )
            .await;
            let req_json = serde_json::to_value(&*body).unwrap_or_default();
            let sum = summary.clone().unwrap_or_default();
            record_history(
                &history,
                "design",
                &sum,
                req_json,
                serde_json::to_value(&resp).ok(),
                true,
            );
            HttpResponse::Ok().json(resp)
        }
        Err(e) => {
            record(
                &engine,
                GameLearningDomain::GameDesign,
                task_id,
                summary.clone(),
                start.elapsed().as_millis() as u64,
                false,
                None,
            )
            .await;
            let req_json = serde_json::to_value(&*body).unwrap_or_default();
            let sum = summary.unwrap_or_default();
            record_history(&history, "design", &sum, req_json, None, false);
            HttpResponse::InternalServerError()
                .json(serde_json::json!({ "error": e }))
        }
    }
}

pub async fn translate_code(
    body: web::Json<TranslateBody>,
    engine: web::Data<Arc<GameLearningEngine>>,
    cache: web::Data<Arc<LlmCache>>,
    history: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    let cache_key = key_for("translate", &*body);
    if let Some(hit) = cache_hit(&cache, cache_key) {
        return hit;
    }

    let translator = CodeTranslator::new(body.fast);
    let task_id = uuid::Uuid::new_v4().to_string();
    let start = Instant::now();

    let request = CodeTranslationRequest {
        source_code: body.source_code.clone(),
        source_language: body.source_language.clone(),
        target_language: body.target_language.clone(),
        context: body.context.clone(),
        asset_context: body.asset_context.clone(),
    };

    let summary = Some(format!(
        "Code translation {} → {}: {}",
        body.source_language,
        body.target_language,
        truncate(&body.context, 120)
    ));

    match translator.translate(request).await {
        Ok(resp) => {
            let elapsed = start.elapsed().as_millis() as u64;
            cache_store(&cache, cache_key, &resp);
            record(
                &engine,
                GameLearningDomain::CodeTranslation,
                task_id,
                summary.clone(),
                elapsed,
                true,
                Some(resp.confidence as f64 * 100.0),
            )
            .await;
            let req_json = serde_json::to_value(&*body).unwrap_or_default();
            let sum = summary.clone().unwrap_or_default();
            record_history(
                &history,
                "translate",
                &sum,
                req_json,
                serde_json::to_value(&resp).ok(),
                true,
            );
            HttpResponse::Ok().json(resp)
        }
        Err(e) => {
            record(
                &engine,
                GameLearningDomain::CodeTranslation,
                task_id,
                summary.clone(),
                start.elapsed().as_millis() as u64,
                false,
                None,
            )
            .await;
            let req_json = serde_json::to_value(&*body).unwrap_or_default();
            let sum = summary.unwrap_or_default();
            record_history(&history, "translate", &sum, req_json, None, false);
            HttpResponse::InternalServerError()
                .json(serde_json::json!({ "error": e }))
        }
    }
}

pub async fn check_consistency(
    body: web::Json<ConsistencyBody>,
    engine: web::Data<Arc<GameLearningEngine>>,
    history: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    let consistency = CharacterConsistency::new();
    let task_id = uuid::Uuid::new_v4().to_string();
    let start = Instant::now();

    let request = ConsistencyCheckRequest {
        frames_data: body.frames_data.clone(),
        frame_count: body.frame_count,
        width: body.width,
        height: body.height,
    };

    let summary = Some(format!(
        "Character consistency check: {} frames, {}x{}",
        body.frame_count, body.width, body.height
    ));

    match consistency.check_consistency(request).await {
        Ok(resp) => {
            let elapsed = start.elapsed().as_millis() as u64;
            record(
                &engine,
                GameLearningDomain::CharacterConsistency,
                task_id,
                summary.clone(),
                elapsed,
                resp.consistency_score >= 0.5,
                Some(resp.consistency_score as f64 * 100.0),
            )
            .await;
            // frames_data puede ser enorme: el request del historial guarda
            // solo los parámetros (nunca los bytes de los frames).
            let req_json = serde_json::json!({
                "frame_count": body.frame_count,
                "width": body.width,
                "height": body.height,
            });
            let sum = summary.clone().unwrap_or_default();
            record_history(
                &history,
                "consistency",
                &sum,
                req_json,
                serde_json::to_value(&resp).ok(),
                resp.consistency_score >= 0.5,
            );
            HttpResponse::Ok().json(resp)
        }
        Err(e) => {
            record(
                &engine,
                GameLearningDomain::CharacterConsistency,
                task_id,
                summary.clone(),
                start.elapsed().as_millis() as u64,
                false,
                None,
            )
            .await;
            let req_json = serde_json::json!({
                "frame_count": body.frame_count,
                "width": body.width,
                "height": body.height,
            });
            let sum = summary.unwrap_or_default();
            record_history(&history, "consistency", &sum, req_json, None, false);
            HttpResponse::InternalServerError()
                .json(serde_json::json!({ "error": e }))
        }
    }
}

/// POST /api/v1/game-dev/consistency/palette
///
/// Consistencia de paleta REAL: histograma RGB 4x4x4 (64 bins) sobre ambas
/// imágenes redimensionadas a 8x8 + similitud coseno.
/// body: {"image_a_base64": "...", "image_b_base64": "..."}
/// → {"score":0..1,"verdict":"consistent|similar|drift","bins_a":[64],"bins_b":[64]}
pub async fn check_palette_consistency(
    body: web::Json<PaletteBody>,
    history: web::Data<Arc<HistoryStore>>,
) -> impl Responder {
    match palette_scorer::score_pair(&body.image_a_base64, &body.image_b_base64) {
        Ok(score) => {
            let response = serde_json::json!({
                "score": score.score,
                "verdict": score.verdict,
                "bins_a": score.bins_a,
                "bins_b": score.bins_b,
            });
            let req_json = serde_json::json!({
                "image_a_base64_len": body.image_a_base64.len(),
                "image_b_base64_len": body.image_b_base64.len(),
            });
            record_history(
                &history,
                "consistency",
                &format!("Palette consistency: score {:.3} ({})", score.score, score.verdict),
                req_json,
                Some(response.clone()),
                true,
            );
            HttpResponse::Ok().json(response)
        }
        Err(e) => {
            let req_json = serde_json::json!({
                "image_a_base64_len": body.image_a_base64.len(),
                "image_b_base64_len": body.image_b_base64.len(),
            });
            record_history(
                &history,
                "consistency",
                "Palette consistency: decode error",
                req_json,
                None,
                false,
            );
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": e.to_string(),
            }))
        }
    }
}
