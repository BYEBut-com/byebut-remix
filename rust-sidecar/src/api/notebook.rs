//! ByeBut Notebook API — `/api/v1/notebook/*`
//!
//! Expone `src/byebut_notebook/` (research assistant local-first, ~2.2K líneas
//! que estaban compiladas pero sin wiring — Plan de Consolidación Fase 2,
//! OK de producto 2026-11-13).
//!
//! EXPUESTO (real):
//! - CRUD de notebooks + sources + registro de artifacts (SQLite `NOTEBOOK_DB_PATH`)
//! - Generación real: mind_map (TopicModeler+RelationExtractor de `crate::ml`),
//!   flashcards, slide_deck, infographic, report, citations, source parsing
//!
//! NO expuesto (honestidad):
//! - audio_overview / video_overview: sus `generate()` son TODO stubs que
//!   devuelven shells vacíos (Candle TTS / FFmpeg no implementados).
//! - chat: requiere HybridRAG + LocalKnowledgeBase (wiring pesado, pendiente).
//! - `POST /notebooks/{id}/artifacts` solo REGISTRA el artifact en DB —
//!   la generación real va por `/generate/*` (devuelve `generation_via` hint).

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use serde_json::json;
use sqlx::SqlitePool;

use crate::byebut_notebook::flashcards::{Difficulty, FlashcardConfig};
use crate::byebut_notebook::infographics::{ImageFormat, VisualType};
use crate::byebut_notebook::{
    ArtifactType, CitationExtractor, FlashcardGenerator, InfographicConfig, InfographicGenerator,
    MindMapGenerator, NotebookManager, ReportConfig, ReportGenerator, SlideDeckConfig,
    SlideDeckGenerator, Source, SourceParser,
};

/// Estado del notebook — una sola instancia compartida entre workers Actix.
pub struct NotebookApiState {
    pub manager: Option<NotebookManager>,
    pub flashcards: Option<FlashcardGenerator>,
    pub mind_map: MindMapGenerator,
    pub slides: SlideDeckGenerator,
    pub infographics: InfographicGenerator,
    pub reports: ReportGenerator,
    pub sources_parser: SourceParser,
    pub citations: CitationExtractor,
}

impl NotebookApiState {
    /// `db_path` default: `data/notebooks.db` (override: `NOTEBOOK_DB_PATH`).
    /// Si la apertura de SQLite falla, el estado queda degradado (manager=None)
    /// y los endpoints CRUD devuelven 503 — los /generate/* siguen funcionando.
    pub async fn new() -> Self {
        let db_path =
            std::env::var("NOTEBOOK_DB_PATH").unwrap_or_else(|_| "data/notebooks.db".to_string());

        let manager = match NotebookManager::new(&db_path).await {
            Ok(m) => Some(m),
            Err(e) => {
                tracing::warn!(
                    "[Notebook] NotebookManager init failed ({}): {}",
                    db_path,
                    e
                );
                None
            }
        };

        // FlashcardGenerator necesita su propio pool al mismo archivo SQLite
        // (el schema ya lo creó NotebookManager::new).
        use sqlx::sqlite::SqliteConnectOptions;
        use std::str::FromStr;
        let connect_options = SqliteConnectOptions::from_str(&db_path)
            .unwrap_or_else(|_| SqliteConnectOptions::new().filename(&db_path))
            .create_if_missing(true);
        let flashcards = match SqlitePool::connect_with(connect_options).await {
            Ok(pool) => Some(FlashcardGenerator::new(pool)),
            Err(e) => {
                tracing::warn!("[Notebook] flashcard pool failed: {}", e);
                None
            }
        };

        Self {
            manager,
            flashcards,
            mind_map: MindMapGenerator::new(),
            slides: SlideDeckGenerator::new(),
            infographics: InfographicGenerator::new(),
            reports: ReportGenerator::new(None, None),
            sources_parser: SourceParser::new(),
            citations: CitationExtractor::new(),
        }
    }
}

fn db_unavailable() -> HttpResponse {
    HttpResponse::ServiceUnavailable().json(json!({
        "status": "error",
        "error": "notebook storage unavailable (SQLite init failed)",
    }))
}

fn parse_uuid(s: &str) -> Option<uuid::Uuid> {
    uuid::Uuid::parse_str(s).ok()
}

// ── Notebooks CRUD ────────────────────────────────────────────────────────

async fn list_notebooks(state: web::Data<NotebookApiState>) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    match m.list().await {
        Ok(notebooks) => HttpResponse::Ok().json(json!({
            "status": "ok",
            "count": notebooks.len(),
            "notebooks": notebooks,
        })),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct CreateNotebookRequest {
    title: String,
}

async fn create_notebook(
    state: web::Data<NotebookApiState>,
    body: web::Json<CreateNotebookRequest>,
) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    if body.title.trim().is_empty() {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"title required"}));
    }
    match m.create(&body.title).await {
        Ok(nb) => HttpResponse::Created().json(json!({"status":"ok","notebook":nb})),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

async fn get_notebook(
    state: web::Data<NotebookApiState>,
    path: web::Path<String>,
) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    let Some(id) = parse_uuid(&path) else {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"invalid uuid"}));
    };
    match m.get(id).await {
        Ok(Some(nb)) => HttpResponse::Ok().json(json!({"status":"ok","notebook":nb})),
        Ok(None) => {
            HttpResponse::NotFound().json(json!({"status":"error","error":"notebook not found"}))
        }
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

async fn get_notebook_sources(
    state: web::Data<NotebookApiState>,
    path: web::Path<String>,
) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    let Some(id) = parse_uuid(&path) else {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"invalid uuid"}));
    };
    match m.get_sources(id).await {
        Ok(sources) => HttpResponse::Ok().json(json!({
            "status":"ok",
            "notebook_id":id.to_string(),
            "count":sources.len(),
            "sources":sources,
        })),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

async fn delete_notebook(
    state: web::Data<NotebookApiState>,
    path: web::Path<String>,
) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    let Some(id) = parse_uuid(&path) else {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"invalid uuid"}));
    };
    match m.delete(id).await {
        Ok(()) => HttpResponse::Ok().json(json!({"status":"ok","deleted":id.to_string()})),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct AddSourceRequest {
    /// Source con serde tag "source_type": {"source_type":"Text","content":"...","title":"..."}
    source: Source,
}

async fn add_source(
    state: web::Data<NotebookApiState>,
    path: web::Path<String>,
    body: web::Json<AddSourceRequest>,
) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    let Some(id) = parse_uuid(&path) else {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"invalid uuid"}));
    };
    match m.add_source(id, body.source.clone()).await {
        Ok(()) => HttpResponse::Created().json(json!({"status":"ok","notebook_id":id.to_string()})),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct GenerateArtifactRequest {
    /// mind_map | audio_overview | video_overview | flashcard_deck | infographic | slide_deck | report
    #[serde(rename = "type")]
    artifact_type: String,
}

async fn register_artifact(
    state: web::Data<NotebookApiState>,
    path: web::Path<String>,
    body: web::Json<GenerateArtifactRequest>,
) -> impl Responder {
    let Some(m) = &state.manager else {
        return db_unavailable();
    };
    let Some(id) = parse_uuid(&path) else {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"invalid uuid"}));
    };
    let at = match body.artifact_type.as_str() {
        "mind_map" => ArtifactType::MindMap,
        "audio_overview" => ArtifactType::AudioOverview,
        "video_overview" => ArtifactType::VideoOverview,
        "flashcard_deck" => ArtifactType::FlashcardDeck,
        "infographic" => ArtifactType::Infographic,
        "slide_deck" => ArtifactType::SlideDeck,
        "report" => ArtifactType::Report,
        other => {
            return HttpResponse::BadRequest().json(json!({
                "status":"error",
                "error":format!("unknown artifact type: {}", other),
            }))
        }
    };
    match m.generate_artifact(id, at).await {
        Ok(artifact) => HttpResponse::Ok().json(json!({
            "status": "ok",
            "artifact": artifact,
            "note": "artifact registered; run the matching /generate/* endpoint for real content",
        })),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

// ── Generación real desde sources ─────────────────────────────────────────

#[derive(Deserialize)]
struct GenerateRequest {
    /// Sources con tag "source_type" (mismo formato que Source).
    sources: Vec<Source>,
}

async fn generate_mindmap(
    state: web::Data<NotebookApiState>,
    body: web::Json<GenerateRequest>,
) -> impl Responder {
    if body.sources.is_empty() {
        return HttpResponse::BadRequest()
            .json(json!({"status":"error","error":"sources required"}));
    }
    match state
        .mind_map
        .generate_from_sources(body.sources.clone())
        .await
    {
        Ok(mm) => {
            let svg = state.mind_map.export_svg(&mm).await.ok();
            HttpResponse::Ok().json(json!({"status":"ok","mind_map":mm,"svg":svg}))
        }
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct FlashcardsRequest {
    sources: Vec<Source>,
    #[serde(default)]
    difficulty: Option<String>, // "Easy" | "Medium" | "Hard"
    #[serde(default)]
    prompt: Option<String>,
}

async fn generate_flashcards(
    state: web::Data<NotebookApiState>,
    body: web::Json<FlashcardsRequest>,
) -> impl Responder {
    let Some(fc) = &state.flashcards else {
        return db_unavailable();
    };
    if body.sources.is_empty() {
        return HttpResponse::BadRequest()
            .json(json!({"status":"error","error":"sources required"}));
    }
    let difficulty = match body.difficulty.as_deref() {
        Some("Easy") | Some("easy") => Difficulty::Easy,
        Some("Hard") | Some("hard") => Difficulty::Hard,
        _ => Difficulty::Medium,
    };
    let config = FlashcardConfig {
        difficulty,
        prompt: body.prompt.clone(),
    };
    match fc.generate(body.sources.clone(), config).await {
        Ok(deck) => HttpResponse::Ok().json(json!({"status":"ok","deck":deck})),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct SlidesRequest {
    sources: Vec<Source>,
    #[serde(default)]
    slide_count: Option<usize>,
    #[serde(default)]
    theme: Option<String>,
}

async fn generate_slides(
    state: web::Data<NotebookApiState>,
    body: web::Json<SlidesRequest>,
) -> impl Responder {
    if body.sources.is_empty() {
        return HttpResponse::BadRequest()
            .json(json!({"status":"error","error":"sources required"}));
    }
    let config = SlideDeckConfig {
        slide_count: body.slide_count.unwrap_or(8),
        theme: body
            .theme
            .clone()
            .unwrap_or_else(|| "professional".to_string()),
    };
    match state.slides.generate(body.sources.clone(), config).await {
        Ok(deck) => HttpResponse::Ok().json(json!({"status":"ok","deck":deck})),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct InfographicRequest {
    sources: Vec<Source>,
    #[serde(default)]
    format: Option<String>, // "Png" | "Svg" | "Jpeg"
    #[serde(default)]
    visual_type: Option<String>, // "BarChart" | "PieChart" | "Timeline" | "IconList" | "ComparisonTable"
}

async fn generate_infographic(
    state: web::Data<NotebookApiState>,
    body: web::Json<InfographicRequest>,
) -> impl Responder {
    if body.sources.is_empty() {
        return HttpResponse::BadRequest()
            .json(json!({"status":"error","error":"sources required"}));
    }
    let format = match body.format.as_deref() {
        Some("Svg") | Some("svg") => ImageFormat::Svg,
        Some("Jpeg") | Some("jpeg") | Some("jpg") => ImageFormat::Jpeg,
        _ => ImageFormat::Png,
    };
    let visual_type = match body.visual_type.as_deref() {
        Some("PieChart") => VisualType::PieChart,
        Some("Timeline") => VisualType::Timeline,
        Some("IconList") => VisualType::IconList,
        Some("ComparisonTable") => VisualType::ComparisonTable,
        _ => VisualType::BarChart,
    };
    let config = InfographicConfig {
        format,
        visual_type,
    };
    match state
        .infographics
        .generate(body.sources.clone(), config)
        .await
    {
        Ok(inf) => {
            let svg = state.infographics.export_svg(&inf).await.ok();
            HttpResponse::Ok().json(json!({"status":"ok","infographic":inf,"svg":svg}))
        }
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct ReportRequest {
    sources: Vec<Source>,
    /// "Interactive" | "Document" | "ESG" | "DRP"
    /// ESG/DRP requieren engines no configurados → error honesto del módulo.
    report_type: String,
    #[serde(default)]
    template: Option<String>,
}

async fn generate_report(
    state: web::Data<NotebookApiState>,
    body: web::Json<ReportRequest>,
) -> impl Responder {
    let report_type = match body.report_type.as_str() {
        "Interactive" | "interactive" => crate::byebut_notebook::ReportType::Interactive,
        "ESG" | "esg" => crate::byebut_notebook::ReportType::ESG,
        "DRP" | "drp" => crate::byebut_notebook::ReportType::DRP,
        _ => crate::byebut_notebook::ReportType::Document,
    };
    let config = ReportConfig {
        report_type,
        template: body.template.clone(),
    };
    match state.reports.generate(body.sources.clone(), config).await {
        Ok(report) => HttpResponse::Ok().json(json!({"status":"ok","report":report})),
        Err(e) => HttpResponse::BadRequest().json(json!({"status":"error","error":e.to_string()})),
    }
}

// ── Sources parsing + citations ───────────────────────────────────────────

#[derive(Deserialize)]
struct ParseRequest {
    /// "pdf" | "docx" | "web" (audio/video son stubs del módulo → 501)
    kind: String,
    /// path local (pdf/docx) o URL (web)
    target: String,
}

async fn parse_source(
    state: web::Data<NotebookApiState>,
    body: web::Json<ParseRequest>,
) -> impl Responder {
    let result = match body.kind.as_str() {
        "pdf" => state.sources_parser.parse_pdf(&body.target).await,
        "docx" => state.sources_parser.parse_docx(&body.target).await,
        "web" => state.sources_parser.parse_web(&body.target).await,
        "audio" | "video" => {
            return HttpResponse::NotImplemented().json(json!({
                "status":"error",
                "error":"audio/video parsing not implemented in byebut_notebook (stub)",
            }))
        }
        other => {
            return HttpResponse::BadRequest().json(json!({
                "status":"error",
                "error":format!("unknown kind: {} (use pdf|docx|web)", other),
            }))
        }
    };
    match result {
        Ok(parsed) => HttpResponse::Ok().json(json!({"status":"ok","parsed":parsed})),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

#[derive(Deserialize)]
struct CitationsRequest {
    text: String,
    source_id: String,
}

async fn extract_citations(
    state: web::Data<NotebookApiState>,
    body: web::Json<CitationsRequest>,
) -> impl Responder {
    let Some(sid) = parse_uuid(&body.source_id) else {
        return HttpResponse::BadRequest()
            .json(json!({"status":"error","error":"invalid source_id uuid"}));
    };
    if body.text.trim().is_empty() {
        return HttpResponse::BadRequest().json(json!({"status":"error","error":"text required"}));
    }
    match state.citations.extract(&body.text, sid).await {
        Ok(citations) => HttpResponse::Ok().json(json!({
            "status":"ok",
            "count":citations.len(),
            "citations":citations,
        })),
        Err(e) => HttpResponse::InternalServerError()
            .json(json!({"status":"error","error":e.to_string()})),
    }
}

/// GET /api/v1/notebook/capabilities — qué está realmente implementado.
async fn capabilities() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "module": "byebut_notebook",
        "storage": "sqlite (NOTEBOOK_DB_PATH, default data/notebooks.db)",
        "implemented": [
            "notebooks CRUD", "sources (add)", "artifact registration",
            "generate/mindmap (TopicModeler+RelationExtractor)",
            "generate/flashcards", "generate/slides", "generate/infographic",
            "generate/report (Interactive|Document; ESG/DRP error si engines ausentes)",
            "parse (pdf|docx|web)", "citations/extract"
        ],
        "not_implemented": [
            "audio_overview (TODO stub)", "video_overview (TODO stub)",
            "chat RAG (requiere HybridRAG+LocalKnowledgeBase wiring)",
            "parse audio|video (stubs)"
        ],
        "content_chars_received": "sources[] con source_type tag",
    }))
}

/// Configura las rutas — scope `/v1/notebook` dentro del padre `/api`
/// (path final `/api/v1/notebook/*`). Debe registrarse antes del `/v1` genérico.
pub fn configure_notebook_routes(cfg: &mut web::ServiceConfig, state: web::Data<NotebookApiState>) {
    cfg.service(
        web::scope("/v1/notebook")
            .app_data(state)
            .route("/capabilities", web::get().to(capabilities))
            .route("/notebooks", web::get().to(list_notebooks))
            .route("/notebooks", web::post().to(create_notebook))
            .route("/notebooks/{id}", web::get().to(get_notebook))
            .route("/notebooks/{id}", web::delete().to(delete_notebook))
            .route(
                "/notebooks/{id}/sources",
                web::get().to(get_notebook_sources),
            )
            .route("/notebooks/{id}/sources", web::post().to(add_source))
            .route(
                "/notebooks/{id}/artifacts",
                web::post().to(register_artifact),
            )
            .route("/generate/mindmap", web::post().to(generate_mindmap))
            .route("/generate/flashcards", web::post().to(generate_flashcards))
            .route("/generate/slides", web::post().to(generate_slides))
            .route(
                "/generate/infographic",
                web::post().to(generate_infographic),
            )
            .route("/generate/report", web::post().to(generate_report))
            .route("/parse", web::post().to(parse_source))
            .route("/citations/extract", web::post().to(extract_citations)),
    );
}
