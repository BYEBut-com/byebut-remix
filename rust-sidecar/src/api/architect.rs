//! Sentient Architect API — `/api/v1/architect/*`
//!
//! Expone el antiguo módulo huérfano `modules/sentient_architect.rs`:
//! knowledge graph REAL del repo (escaneo de `src/modules/**/*.rs`),
//! guardrails de dependencias circulares, auto-documentación y pattern matching.
//!
//! `source: "repo_scan_v1"` — todo lo que devuelve es medido del disco,
//! no heurística ni template.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use crate::modules::sentient_architect::{ChangeType, SentientArchitect};

/// Estado compartido del arquitecto.
pub struct ArchitectState {
    pub architect: Arc<SentientArchitect>,
    /// Último GraphBuildReport (para GET /graph sin re-escanear).
    pub last_report: Mutex<Option<serde_json::Value>>,
}

impl ArchitectState {
    pub fn new() -> Self {
        Self {
            architect: Arc::new(SentientArchitect::new()),
            last_report: Mutex::new(None),
        }
    }
}

impl Default for ArchitectState {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Deserialize)]
pub struct BuildGraphRequest {
    /// Root a escanear. Default: CARGO_MANIFEST_DIR (rust-sidecar/).
    /// Acepta también el workspace root (resuelve rust-sidecar/src/modules).
    #[serde(default)]
    pub root: Option<String>,
}

/// POST /api/v1/architect/graph/build — escanea el repo y construye el grafo real.
async fn build_graph(
    state: web::Data<ArchitectState>,
    body: Option<web::Json<BuildGraphRequest>>,
) -> impl Responder {
    let root = body
        .and_then(|b| b.root.clone())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")));

    match state.architect.build_graph_from_scan(&root).await {
        Ok(report) => {
            let report_json = serde_json::to_value(&report).unwrap_or(serde_json::Value::Null);
            if let Ok(mut slot) = state.last_report.lock() {
                *slot = Some(report_json.clone());
            }
            let graph = state.architect.architecture_graph_snapshot().await;
            HttpResponse::Ok().json(serde_json::json!({
                "status": "ok",
                "source": report.source,
                "report": report_json,
                "graph": graph,
            }))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

/// GET /api/v1/architect/graph — grafo actual + último reporte de build.
async fn get_graph(state: web::Data<ArchitectState>) -> impl Responder {
    let graph = state.architect.architecture_graph_snapshot().await;
    let report = state.last_report.lock().ok().and_then(|r| r.clone());
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "source": "repo_scan_v1",
        "graph": graph,
        "last_build": report,
    }))
}

/// GET /api/v1/architect/graph/node/{id} — detalle de un nodo.
async fn get_node(state: web::Data<ArchitectState>, path: web::Path<String>) -> impl Responder {
    let id = path.into_inner();
    let graph = state.architect.architecture_graph_snapshot().await;
    match graph.get("nodes").and_then(|n| n.get(&id)) {
        Some(node) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "node": node,
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "status": "error",
            "error": format!("node not found: {}", id),
        })),
    }
}

/// POST /api/v1/architect/guardrails — corre guardrails sobre el grafo actual.
/// Detecta dependencias circulares REALES entre módulos.
async fn check_guardrails(state: web::Data<ArchitectState>) -> impl Responder {
    match state.architect.check_guardrails().await {
        Ok(violations) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "source": "repo_scan_v1",
            "violations": violations,
            "count": violations_len(&violations),
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

fn violations_len(v: &[crate::modules::sentient_architect::GuardrailViolation]) -> usize {
    v.len()
}

/// POST /api/v1/architect/docs — auto-documentación de todos los nodos del grafo.
async fn generate_docs(state: web::Data<ArchitectState>) -> impl Responder {
    match state.architect.generate_documentation().await {
        Ok(docs) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "source": "repo_scan_v1",
            "count": docs.len(),
            "docs": docs,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

/// POST /api/v1/architect/patterns — pattern matching arquitectónico.
async fn analyze_patterns(state: web::Data<ArchitectState>) -> impl Responder {
    match state.architect.analyze_patterns().await {
        Ok(matches) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "source": "repo_scan_v1",
            "count": matches.len(),
            "matches": matches,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

#[derive(Debug, Deserialize)]
pub struct ImpactRequest {
    /// Tipo de cambio (module_added, module_removed, api_changed, ...)
    #[serde(default = "default_change_type")]
    pub change_type: String,
    /// Módulo afectado (node id, p.ej. "modules::blockchain::layer1_token_engine")
    pub module: String,
    /// Vertical afectada (p.ej. "blockchain")
    #[serde(default = "default_vertical")]
    pub vertical: String,
}

fn default_change_type() -> String {
    "module_modified".to_string()
}
fn default_vertical() -> String {
    "core".to_string()
}

fn parse_change_type(s: &str) -> ChangeType {
    match s.to_lowercase().as_str() {
        "moduleadded" | "module_added" | "added" => ChangeType::ModuleAdded,
        "moduleremoved" | "module_removed" | "removed" => ChangeType::ModuleRemoved,
        "modulemodified" | "module_modified" | "modified" => ChangeType::ModuleModified,
        "dependencyadded" | "dependency_added" => ChangeType::DependencyAdded,
        "dependencyremoved" | "dependency_removed" => ChangeType::DependencyRemoved,
        "apichanged" | "api_changed" => ChangeType::APIChanged,
        "databaseschemachanged" | "database_schema_changed" => ChangeType::DatabaseSchemaChanged,
        _ => ChangeType::ModuleModified,
    }
}

/// POST /api/v1/architect/impact — análisis de impacto cross-vertical de un cambio.
async fn analyze_impact(
    state: web::Data<ArchitectState>,
    body: web::Json<ImpactRequest>,
) -> impl Responder {
    let ct = parse_change_type(&body.change_type);
    match state
        .architect
        .analyze_cross_vertical_impact(ct, &body.module, &body.vertical)
        .await
    {
        Ok(analysis) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "source": "repo_scan_v1",
            "analysis": analysis,
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "status": "error",
            "error": e.to_string(),
        })),
    }
}

/// Configura las rutas del arquitecto.
///
/// OJO: en `main.rs` todo cuelga del scope padre `/api`, así que este scope
/// debe ser `/v1/architect` (path final `/api/v1/architect/*`) y registrarse
/// ANTES del scope genérico `/v1` — Actix captura por prefijo en orden.
/// `state` debe crearse UNA vez fuera del closure de `HttpServer::new`:
/// Actix crea una App por worker y `web::Data::new()` dentro del scope
/// duplicaría el grafo por worker (cada request caería en un grafo distinto).
pub fn configure_architect_routes(cfg: &mut web::ServiceConfig, state: web::Data<ArchitectState>) {
    cfg.service(
        web::scope("/v1/architect")
            .app_data(state)
            .route("/graph/build", web::post().to(build_graph))
            .route("/graph", web::get().to(get_graph))
            .route("/graph/node/{id}", web::get().to(get_node))
            .route("/guardrails", web::post().to(check_guardrails))
            .route("/docs", web::post().to(generate_docs))
            .route("/patterns", web::post().to(analyze_patterns))
            .route("/impact", web::post().to(analyze_impact)),
    );
}
