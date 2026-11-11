//! Domain Predictors API — expone los predictores migrados desde el legacy
//! `rust-sidecar` al workspace (`prediction_modules::{timing, fatigue}`).
//!
//! Instancias globales vía `OnceLock` (mismo patrón que `dimension_registry`):
//! actix crea un `App` por worker y cada worker necesita ver el MISMO estado
//! de los predictores para que tracking/métricas no se fragmenten.
//!
//! Rutas (bajo /api/v1/predictions/):
//! - POST /timing/record        — registrar duración de un step
//! - GET  /timing/predict       — predecir duración total de ejecución
//! - POST /timing/actualize     — reportar duración real (cierra el loop)
//! - POST /fatigue/ingest       — ingerir muestra de uso de pantalla
//! - POST /fatigue/predict      — predecir cuándo se alcanza el límite diario
//! - POST /fatigue/actualize    — reportar minutos reales hasta el umbral
//! - GET  /domain/metrics       — métricas de ambos predictores

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::OnceLock;

use crate::prediction_modules::fatigue::{FatiguePredictor, UsageSample};
use crate::prediction_modules::timing::TimingPredictor;
use crate::prediction_modules::validation::PredictionTrackingSystem;
use std::sync::Arc;

/// Tracker compartido (Postgres-backed) inyectado por `configure_domain_predictors`.
/// Los predictores migrados reportan a ESTE tracker — mismas métricas,
/// drift y calibración que el resto del validation layer.
static SHARED_TRACKER: OnceLock<Arc<PredictionTrackingSystem>> = OnceLock::new();

fn shared_tracker() -> Option<Arc<PredictionTrackingSystem>> {
    SHARED_TRACKER.get().cloned()
}

fn timing() -> &'static TimingPredictor {
    static INSTANCE: OnceLock<TimingPredictor> = OnceLock::new();
    INSTANCE.get_or_init(|| match shared_tracker() {
        Some(t) => TimingPredictor::with_shared_tracking(t),
        None => TimingPredictor::new(),
    })
}

fn fatigue() -> &'static FatiguePredictor {
    static INSTANCE: OnceLock<FatiguePredictor> = OnceLock::new();
    INSTANCE.get_or_init(|| match shared_tracker() {
        Some(t) => FatiguePredictor::with_shared_tracking(t),
        None => FatiguePredictor::new(),
    })
}

fn learning_engine() -> Arc<crate::prediction_modules::learning_engine::PredictionLearningEngine> {
    static INSTANCE: OnceLock<
        Arc<crate::prediction_modules::learning_engine::PredictionLearningEngine>,
    > = OnceLock::new();
    INSTANCE
        .get_or_init(|| {
            // Persistencia JSONL: las métricas de accuracy sobreviven
            // restarts (antes vivían solo en memoria — bug 2026-11-11).
            let engine = crate::prediction_modules::learning_engine::PredictionLearningEngine::with_store(
                crate::prediction_modules::learning_engine::default_store_path(),
            );
            let loaded = engine.load_persisted();
            if loaded > 0 {
                tracing::info!("[LearningEngine] {} execution records restaurados", loaded);
            }
            Arc::new(engine)
        })
        .clone()
}

// ─── Request types ────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct TimingRecordRequest {
    pub step_name: String,
    pub duration_ms: u64,
}

#[derive(Debug, Deserialize)]
pub struct TimingActualizeRequest {
    pub prediction_id: uuid::Uuid,
    pub actual_duration_ms: f64,
}

#[derive(Debug, Deserialize)]
pub struct FatigueIngestRequest {
    /// Minutos acumulados de pantalla desde medianoche.
    pub screen_minutes: f64,
    #[serde(default)]
    pub app_category: Option<String>,
    #[serde(default)]
    pub device_id: Option<String>,
    /// ISO-8601; default ahora.
    #[serde(default)]
    pub timestamp: Option<chrono::DateTime<chrono::Utc>>,
}

#[derive(Debug, Deserialize)]
pub struct FatiguePredictRequest {
    pub daily_limit_minutes: u32,
}

#[derive(Debug, Deserialize)]
pub struct FatigueActualizeRequest {
    pub prediction_id: uuid::Uuid,
    pub actual_minutes_until: f64,
}

/// El body es el JSON de `BusinessContext` (segment, market_tier, etc.).

// ─── Handlers ─────────────────────────────────────────────────────────────────

async fn timing_record(body: web::Json<TimingRecordRequest>) -> impl Responder {
    if body.step_name.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": "step_name is required"
        }));
    }
    timing()
        .record_step_timing(body.step_name.clone(), body.duration_ms)
        .await;
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "step_name": body.step_name,
        "duration_ms": body.duration_ms,
        "sample_count": timing().get_sample_count(),
    }))
}

async fn timing_predict() -> impl Responder {
    match timing().predict_execution_duration().await {
        Some(prediction) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "prediction": prediction,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "status": "insufficient_samples",
            "sample_count": timing().get_sample_count(),
            "min_samples": 3,
        })),
    }
}

async fn timing_actualize(body: web::Json<TimingActualizeRequest>) -> impl Responder {
    match timing().actualize_prediction(body.prediction_id, body.actual_duration_ms) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({"status": "ok"})),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

async fn fatigue_ingest(body: web::Json<FatigueIngestRequest>) -> impl Responder {
    let sample = UsageSample {
        timestamp: body.timestamp.unwrap_or_else(chrono::Utc::now),
        screen_minutes: body.screen_minutes,
        app_category: body.app_category.clone(),
        device_id: body.device_id.clone().unwrap_or_else(|| "api".to_string()),
    };
    fatigue().ingest_sample(sample);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "sample_count": fatigue().sample_count(),
    }))
}

async fn fatigue_predict(body: web::Json<FatiguePredictRequest>) -> impl Responder {
    match fatigue().predict_threshold(body.daily_limit_minutes) {
        Some(prediction) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "prediction": prediction,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "status": "insufficient_samples",
            "sample_count": fatigue().sample_count(),
            "min_samples": 3,
        })),
    }
}

async fn fatigue_actualize(body: web::Json<FatigueActualizeRequest>) -> impl Responder {
    match fatigue().actualize_prediction(body.prediction_id, body.actual_minutes_until) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({"status": "ok"})),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// POST /api/v1/predictions/segment — predicciones por segmento de negocio
/// (ParentalControl/ESG/COPPA/GDPRK/CarbonFootprint/DeviceAgentSecurity).
async fn segment_predictions(
    body: web::Json<crate::prediction_modules::business_context::BusinessContext>,
) -> impl Responder {
    let context = body.into_inner();
    let predictions = match shared_tracker() {
        Some(t) => crate::prediction_modules::specialized_predictors::generate_segment_predictions_with_tracking(
            &context,
            t,
        ),
        None => crate::prediction_modules::specialized_predictors::generate_segment_predictions(
            &context,
        ),
    };
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "segment": context.segment,
        "count": predictions.len(),
        "predictions": predictions,
    }))
}

#[derive(Debug, Deserialize)]
pub struct BiologicalRequest {
    pub data: Vec<crate::prediction_modules::biological_engine::HistoricalDataPoint>,
}

/// POST /api/v1/predictions/biological/predict — forecast ARIMA 7 días.
async fn biological_predict(
    body: web::Json<BiologicalRequest>,
) -> impl Responder {
    match crate::prediction_modules::biological_engine::BiologicalPredictionEngine::predict_efficiency_7days(
        &body.data,
    ) {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "result": result,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// POST /api/v1/predictions/biological/degradation — análisis MTBF/degradación.
async fn biological_degradation(
    body: web::Json<BiologicalRequest>,
) -> impl Responder {
    match crate::prediction_modules::biological_engine::BiologicalPredictionEngine::analyze_degradation(
        &body.data,
    ) {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "result": result,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// POST /api/v1/predictions/biological/recovery — trayectoria de recuperación.
async fn biological_recovery(
    body: web::Json<BiologicalRequest>,
) -> impl Responder {
    match crate::prediction_modules::biological_engine::BiologicalPredictionEngine::estimate_recovery_trajectory(
        &body.data,
    ) {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "result": result,
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "status": "error",
            "message": e,
        })),
    }
}

/// GET /api/v1/predictions/learning/metrics — accuracy metrics por dominio.
async fn learning_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "global": learning_engine().get_metrics(),
        "by_domain": learning_engine().get_all_domain_metrics(),
    }))
}

#[derive(Debug, Deserialize)]
pub struct CalibrateRequest {
    pub base_confidence: f64,
    #[serde(default)]
    pub domain: Option<crate::prediction_modules::domain_type::DomainType>,
}

/// POST /api/v1/predictions/learning/calibrate — ajusta confianza según
/// la accuracy histórica del dominio (feedback loop del learning engine).
async fn learning_calibrate(
    body: web::Json<CalibrateRequest>,
) -> impl Responder {
    let calibrated = learning_engine()
        .calibrate_confidence(body.base_confidence, body.domain);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "base_confidence": body.base_confidence,
        "domain": body.domain,
        "calibrated_confidence": calibrated,
    }))
}

/// POST /api/v1/predictions/learning/feedback — registra la ejecución real
/// de una predicción (impact/cost/time predichos vs reales) → alimenta
/// las métricas por dominio y la calibración dinámica.
async fn learning_feedback(
    body: web::Json<crate::prediction_modules::learning_engine::PredictionExecutionRecord>,
) -> impl Responder {
    let record = body.into_inner();
    learning_engine().record_execution(record);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "metrics": learning_engine().get_metrics(),
    }))
}

/// GET /api/v1/predictions/learning/unknown-unknowns — anomalías detectadas
/// (desviaciones >50% entre predicción y realidad). Alimenta el gap-analysis
/// del training loop.
async fn learning_unknown_unknowns() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "unknown_unknowns": learning_engine().get_unknown_unknowns(),
    }))
}

/// Feedback escalar (predicted_value vs actual_value) — payload simple que
/// usa el Express `training-feedback-loops.ts`. Como el struct canónico
/// exige impact/cost/time, el escalar se replica en las 3 dimensiones para
/// que las métricas queden coherentes (mismo error observable en todas).
#[derive(Debug, Deserialize)]
pub struct ScalarFeedbackRequest {
    /// UUID de la predicción, o string arbitrario (se genera UUID nuevo).
    pub prediction_id: Option<String>,
    /// Label de dominio libre ("repo:code_quality", "market", ...).
    #[serde(default)]
    pub domain: Option<String>,
    pub predicted_value: f64,
    pub actual_value: f64,
    #[serde(default)]
    pub confidence_pct: f64,
    #[serde(default)]
    pub was_successful: bool,
}

/// Mapea un label de dominio libre al DomainType más cercano.
fn domain_from_label(label: &str) -> crate::prediction_modules::domain_type::DomainType {
    use crate::prediction_modules::domain_type::DomainType as D;
    let l = label.to_lowercase();
    if l.contains("code") || l.contains("software") || l.contains("repo")
        || l.contains("test") || l.contains("rust") || l.contains("bug")
    {
        D::SoftwareEngineering
    } else if l.contains("esg") || l.contains("carbon") || l.contains("climate") {
        D::ESGCompliance
    } else if l.contains("sustain") || l.contains("environment") {
        D::Sustainability
    } else if l.contains("market") || l.contains("business")
        || l.contains("financ") || l.contains("pricing") || l.contains("revenue")
    {
        D::Finance
    } else if l.contains("health") || l.contains("wellness") || l.contains("biolog") {
        D::Health
    } else if l.contains("predict") || l.contains("timing") || l.contains("fatigue") {
        D::Technology
    } else {
        D::Technology
    }
}

/// POST /api/v1/predictions/learning/feedback-scalar — versión simplificada
/// del feedback para callers que solo tienen un par predicted/actual.
async fn learning_feedback_scalar(
    body: web::Json<ScalarFeedbackRequest>,
) -> impl Responder {
    let b = body.into_inner();
    let prediction_id = b
        .prediction_id
        .as_deref()
        .and_then(|s| uuid::Uuid::parse_str(s).ok())
        .unwrap_or_else(uuid::Uuid::new_v4);
    let domain = b
        .domain
        .as_deref()
        .map(domain_from_label)
        .unwrap_or(crate::prediction_modules::domain_type::DomainType::Technology);

    let record = crate::prediction_modules::learning_engine::PredictionExecutionRecord {
        prediction_id,
        domain,
        predicted_impact: b.predicted_value,
        actual_impact: b.actual_value,
        predicted_cost: b.predicted_value,
        actual_cost: b.actual_value,
        predicted_time_hours: b.predicted_value,
        actual_time_hours: b.actual_value,
        confidence_pct: b.confidence_pct,
        was_successful: b.was_successful,
        executed_at: chrono::Utc::now(),
    };
    learning_engine().record_execution(record);
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "metrics": learning_engine().get_metrics(),
    }))
}

async fn domain_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "timing": {
            "sample_count": timing().get_sample_count(),
            "metrics": timing().get_metrics(),
        },
        "fatigue": {
            "sample_count": fatigue().sample_count(),
            "metrics": fatigue().get_metrics(),
        },
        "timestamp": chrono::Utc::now().to_rfc3339(),
    }))
}

// ─── Unified engine (legacy PredictionEngine + Orchestrator) ──────────────────

fn orchestrator() -> &'static crate::prediction_modules::unified_engine::PredictionOrchestrator {
    static INSTANCE: OnceLock<crate::prediction_modules::unified_engine::PredictionOrchestrator> =
        OnceLock::new();
    INSTANCE.get_or_init(|| match (shared_tracker(), Some(learning_engine())) {
        (Some(t), Some(l)) => crate::prediction_modules::unified_engine::PredictionOrchestrator::with_shared_systems(None, t, l),
        _ => crate::prediction_modules::unified_engine::PredictionOrchestrator::new(None),
    })
}

fn market_research() -> &'static crate::prediction_modules::market_research_engine::MarketResearchEngine {
    static INSTANCE: OnceLock<crate::prediction_modules::market_research_engine::MarketResearchEngine> =
        OnceLock::new();
    INSTANCE.get_or_init(|| match shared_tracker() {
        Some(t) => crate::prediction_modules::market_research_engine::MarketResearchEngine::with_shared_tracking(t),
        None => crate::prediction_modules::market_research_engine::MarketResearchEngine::new(),
    })
}

#[derive(Debug, Deserialize)]
pub struct UnifiedPredictRequest {
    /// "CodeOnly" | "CodeWithKnowledge" | "DomainSpecific" | "Comprehensive"
    /// (serde del enum legacy — PascalCase). Default: Comprehensive.
    #[serde(default)]
    pub scope: Option<crate::prediction_modules::unified_engine::PredictionScope>,
    #[serde(default)]
    pub context: Option<crate::prediction_modules::business_context::BusinessContext>,
}

/// POST /api/v1/predictions/unified/predict — orquestador completo:
/// code + knowledge + dominio + métricas de producción, con calibración
/// del learning engine aplicada a cada confianza.
async fn unified_predict(body: web::Json<UnifiedPredictRequest>) -> impl Responder {
    let scope = body.scope.clone().unwrap_or(
        crate::prediction_modules::unified_engine::PredictionScope::Comprehensive,
    );
    match orchestrator()
        .generate_comprehensive_predictions(scope, body.context.clone())
        .await
    {
        Ok(batch) => HttpResponse::Ok().json(batch),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e,
        })),
    }
}

#[derive(Debug, Deserialize)]
pub struct MarketResearchRequest {
    pub niche: String,
}

/// POST /api/v1/predictions/unified/market-research — investigación de nicho
/// (market size, growth, oportunidades) con tracking en el validation layer.
async fn unified_market_research(body: web::Json<MarketResearchRequest>) -> impl Responder {
    match market_research().research_niche(body.niche.clone()).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::UnprocessableEntity().json(serde_json::json!({
            "status": "error",
            "error": e,
        })),
    }
}

// ─── Config ───────────────────────────────────────────────────────────────────

/// Registra los endpoints de los predictores de dominio migrados.
/// `tracker` es el PredictionTrackingSystem compartido del validation layer
/// (Postgres-backed si DATABASE_URL está configurada).
pub fn configure_domain_predictors(
    cfg: &mut web::ServiceConfig,
    tracker: Arc<PredictionTrackingSystem>,
) {
    // Se llama una vez por worker — el primer set gana, el resto se ignora.
    let _ = SHARED_TRACKER.set(tracker);
    cfg.route(
        "/api/v1/predictions/timing/record",
        web::post().to(timing_record),
    )
    .route(
        "/api/v1/predictions/timing/predict",
        web::get().to(timing_predict),
    )
    .route(
        "/api/v1/predictions/timing/actualize",
        web::post().to(timing_actualize),
    )
    .route(
        "/api/v1/predictions/fatigue/ingest",
        web::post().to(fatigue_ingest),
    )
    .route(
        "/api/v1/predictions/fatigue/predict",
        web::post().to(fatigue_predict),
    )
    .route(
        "/api/v1/predictions/fatigue/actualize",
        web::post().to(fatigue_actualize),
    )
    .route(
        "/api/v1/predictions/domain/metrics",
        web::get().to(domain_metrics),
    )
    .route(
        "/api/v1/predictions/segment",
        web::post().to(segment_predictions),
    )
    .route(
        "/api/v1/predictions/biological/predict",
        web::post().to(biological_predict),
    )
    .route(
        "/api/v1/predictions/biological/degradation",
        web::post().to(biological_degradation),
    )
    .route(
        "/api/v1/predictions/biological/recovery",
        web::post().to(biological_recovery),
    )
    .route(
        "/api/v1/predictions/learning/metrics",
        web::get().to(learning_metrics),
    )
    .route(
        "/api/v1/predictions/learning/calibrate",
        web::post().to(learning_calibrate),
    )
    .route(
        "/api/v1/predictions/learning/feedback",
        web::post().to(learning_feedback),
    )
    .route(
        "/api/v1/predictions/learning/feedback-scalar",
        web::post().to(learning_feedback_scalar),
    )
    .route(
        "/api/v1/predictions/learning/unknown-unknowns",
        web::get().to(learning_unknown_unknowns),
    )
    .route(
        "/api/v1/predictions/unified/predict",
        web::post().to(unified_predict),
    )
    .route(
        "/api/v1/predictions/unified/market-research",
        web::post().to(unified_market_research),
    )
    .route(
        "/api/v1/predictions/research/query",
        web::post().to(research_query),
    );
}

#[derive(Debug, Deserialize)]
pub struct ResearchQueryRequest {
    pub query: String,
    /// Si es false, devuelve solo las fuentes sin interpretación LLM.
    /// Default: true.
    #[serde(default = "default_true")]
    pub interpret: bool,
    /// Si es true (default), una interpretación exitosa se destila al dataset
    /// canónico (`self_generated/research_learnings.jsonl`) — knowledge flywheel.
    #[serde(default = "default_true")]
    pub learn: bool,
    /// "fast" (default): interpretación determinista sin LLM (~ms).
    /// "llm": síntesis + autocrítica con byebut-mistral (~min en CPU).
    /// También configurable con BYEBUT_RESEARCH_MODE=llm.
    #[serde(default)]
    pub mode: Option<String>,
}

fn default_true() -> bool {
    true
}

/// POST /api/v1/predictions/research/query — investigación web libre.
///
/// 1. Recolecta evidencia real (HackerNews, Wikipedia, arXiv, DuckDuckGo,
///    GitHub, Reddit, StackExchange) como DataSources validados.
/// 2. Si `interpret` (default true), el LLM local interpreta los hallazgos
///    junto con el conocimiento interno canónico de ByeBut, y luego se
///    auto-evalúa la coherencia de su interpretación (segunda pasada).
async fn research_query(body: web::Json<ResearchQueryRequest>) -> impl Responder {
    // Fast path por defecto: sin llamadas LLM. La traducción de keywords
    // (~90s en CPU) y la interpretación de dos pasadas (~14min worst-case)
    // son opt-in vía mode="llm" o BYEBUT_RESEARCH_MODE=llm. En fast mode
    // web_research normaliza la query con su heurística keyword_query.
    let llm_mode = body
        .mode
        .as_deref()
        .map(|m| m.eq_ignore_ascii_case("llm"))
        .unwrap_or(false)
        || std::env::var("BYEBUT_RESEARCH_MODE")
            .map(|v| v.eq_ignore_ascii_case("llm"))
            .unwrap_or(false);

    let search_query = if llm_mode {
        crate::prediction_modules::interpretation::english_search_keywords(&body.query)
            .await
            .unwrap_or_else(|| body.query.clone())
    } else {
        body.query.clone()
    };

    let client = crate::prediction_modules::web_research::WebResearchClient::new();
    let sources = client.research(&search_query).await;

    let findings: Vec<String> = sources
        .iter()
        .flat_map(|s| s.data_points.iter().cloned())
        .collect();

    // Digest determinista pre-computado (sources se mueve al json! de abajo).
    let fast_digest = if body.interpret && !llm_mode {
        Some(fast_interpretation(&body.query, &sources))
    } else {
        None
    };

    let mut response = serde_json::json!({
        "status": "ok",
        "query": body.query,
        "sources_retrieved": sources.len(),
        "sources": sources,
        "findings": findings,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });

    if body.interpret {
        if llm_mode {
            let interpretation = crate::prediction_modules::interpretation::interpret(
                &body.query,
                &sources,
            )
            .await;
            response["interpretation"] = serde_json::to_value(&interpretation)
                .unwrap_or_else(|_| serde_json::json!({"degraded": "serialization failed"}));

            if body.learn {
                match crate::prediction_modules::interpretation::record_learning(
                    &body.query,
                    &interpretation,
                    sources.len(),
                ) {
                    Ok(()) => response["learning_recorded"] = serde_json::json!(true),
                    Err(e) => {
                        tracing::warn!("[ResearchQuery] learning record failed: {}", e);
                        response["learning_recorded"] = serde_json::json!(false);
                    }
                }
            }
        } else if let Some(digest) = fast_digest {
            response["interpretation"] = digest;
            response["mode"] = serde_json::json!("fast_deterministic");
        }
    }

    HttpResponse::Ok().json(response)
}

/// Interpretación determinista (~ms): digest estructurado de la evidencia
/// web recolectada, sin generación LLM. Mismo principio que el fast path
/// del PlanningAgent y del panel RAG — velocidad por no-generación.
fn fast_interpretation(
    query: &str,
    sources: &[crate::prediction_modules::validation::DataSource],
) -> serde_json::Value {
    let mut synthesis = format!(
        "[fast-path determinista — sin interpretación LLM] Consulta: {}\n\n",
        query
    );
    if sources.is_empty() {
        synthesis.push_str("Sin evidencia web recuperada para esta consulta.\n");
    }
    for source in sources.iter().take(7) {
        synthesis.push_str(&format!("## {}\n", source.name));
        for dp in source.data_points.iter().take(5) {
            synthesis.push_str(&format!(
                "- {}\n",
                dp.chars().take(200).collect::<String>()
            ));
        }
        synthesis.push('\n');
    }
    synthesis.push_str(
        "NOTA: síntesis determinista de evidencia — no es interpretación LLM.          Usar mode=\"llm\" o BYEBUT_RESEARCH_MODE=llm para síntesis + autocrítica.",
    );
    serde_json::json!({
        "mode": "fast_deterministic",
        "model": "none",
        "synthesis": synthesis,
        "self_critique": "",
        "internal_context_used": false,
        "internal_examples_count": 0,
        "degraded": serde_json::Value::Null,
    })
}

