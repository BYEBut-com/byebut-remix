//! Repo API — el predictor puede ver y razonar sobre el repositorio real.
//!
//! Antes de este módulo, endpoints como `valuation/analyze`,
//! `strategic-query` o `suggest-modules` respondían con plantillas
//! hardcodeadas o keywords. Estos endpoints dan acceso al snapshot
//! medido del repo (`repo_context`) y a una consulta en lenguaje
//! natural respondida por el LLM local sobre ese snapshot.
//!
//! Rutas (bajo `/api/v1/predictions/repo`):
//! - GET  /context — snapshot medido del repo (cache 10 min)
//! - POST /query   — {query, mode: "fast"|"llm", include_diana}
//!   fast: digest determinista sin LLM (~ms)
//!   llm:  síntesis con byebut-mistral sobre el snapshot (~min en CPU)

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Mutex;
use tracing::info;

use crate::prediction_modules::interpretation::{self, OllamaConfig};
use crate::prediction_modules::repo_context;

pub(crate) const REPO_SYSTEM_PROMPT: &str = "Sos el analista de repositorio del Prediction Engine de ByeBut. \nRecibís un snapshot MEDIDO del repo (conteos reales de archivos, líneas, tests, módulos declarados vs wireados, deuda DIANA). Reglas:\n1. Basate SOLO en los datos provistos; si falta un dato, declaralo — nunca inventes cifras.\n2. Distingue explícitamente HECHO MEDIDO vs INFERENCIA TUYA.\n3. Para decisiones de borrado/fusión/arquitectura, considerá cohesión y valor potencial, no solo uso actual.\n4. Respondé en español, conciso y accionable para el humano, PERO preservá citas, código, identificadores, rutas y datos técnicos en su idioma original — la evidencia no se traduce (el inglés comanda el desarrollo, el español es solo display).";

#[derive(Debug, Deserialize)]
pub struct RepoQueryRequest {
    pub query: String,
    /// "fast" (default): digest determinista sin LLM.
    /// "llm": síntesis con byebut-mistral (~min en CPU).
    #[serde(default)]
    pub mode: Option<String>,
    /// Incluir top prioridades de deuda DIANA en el contexto. Default true.
    #[serde(default = "default_true")]
    pub include_diana: bool,
}

fn default_true() -> bool {
    true
}

/// Cache del reporte DIANA del monolito (el scan tarda segundos).
static DIANA_CACHE: Mutex<Option<(std::time::Instant, serde_json::Value)>> = Mutex::new(None);

fn diana_summary_json(root: &str) -> Option<serde_json::Value> {
    let target = format!("{}/rust-sidecar/src", root);
    {
        let guard = DIANA_CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((ts, val)) = guard.as_ref() {
            if ts.elapsed() < std::time::Duration::from_secs(600) {
                return Some(val.clone());
            }
        }
    }
    let engine = rust_shared_modules::DianaEngine::default();
    let report = engine.analyze_directory(&target);
    let val = serde_json::json!({
        "total_items": report.summary.total_items,
        "overall_debt_score": report.summary.overall_debt_score,
        "critical": report.summary.critical_count,
        "high": report.summary.high_count,
        "crash_risk": report.summary.crash_risk_count,
        "remediation_hours": report.summary.total_remediation_hours,
        "top_priorities": report.top_priorities.iter().take(10).map(|p| serde_json::json!({
            "file": p.classified.item.file_path,
            "line": p.classified.item.line_number,
            "debt_type": format!("{:?}", p.classified.item.debt_type),
            "severity": format!("{:?}", p.classified.severity),
            "message": p.classified.item.message,
            "business_value_score": p.business_value_score,
        })).collect::<Vec<_>>(),
    });
    let mut guard = DIANA_CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *guard = Some((std::time::Instant::now(), val.clone()));
    Some(val)
}

pub(crate) async fn repo_context_handler(
    web::Query(params): web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let include_diana = params
        .get("diana")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);

    let snap = tokio::task::spawn_blocking(repo_context::snapshot)
        .await
        .unwrap_or_else(|_| repo_context::collect());

    let mut body = serde_json::to_value(&snap).unwrap_or_else(|_| serde_json::json!({}));
    if include_diana {
        let root = snap.root.clone();
        let diana = tokio::task::spawn_blocking(move || diana_summary_json(&root))
            .await
            .ok()
            .flatten();
        if let Some(obj) = body.as_object_mut() {
            obj.insert(
                "diana".to_string(),
                diana.unwrap_or(serde_json::Value::Null),
            );
        }
    }
    HttpResponse::Ok().json(body)
}

pub(crate) async fn repo_query_handler(body: web::Json<RepoQueryRequest>) -> impl Responder {
    let snap = tokio::task::spawn_blocking(repo_context::snapshot)
        .await
        .unwrap_or_else(|_| repo_context::collect());

    let mut context = repo_context::digest(&snap);
    if body.include_diana {
        let root = snap.root.clone();
        if let Ok(Some(diana)) =
            tokio::task::spawn_blocking(move || diana_summary_json(&root)).await
        {
            context.push_str("\nDEUDA TÉCNICA DIANA (top prioridades por business value):\n");
            context.push_str(&serde_json::to_string_pretty(&diana).unwrap_or_default());
            context.push('\n');
        }
    }

    let llm_mode = body
        .mode
        .as_deref()
        .map(|m| m.eq_ignore_ascii_case("llm"))
        .unwrap_or(false);

    let mut response = serde_json::json!({
        "status": "ok",
        "query": body.query,
        "mode": if llm_mode { "llm" } else { "fast" },
        "repo_root": snap.root,
        "context_digest": context,
        "snapshot": {
            "rust_files": snap.rust_files,
            "rust_loc": snap.rust_loc,
            "ts_files": snap.ts_files,
            "test_files": snap.test_files,
            "unwrap_calls": snap.unwrap_calls,
            "modules_declared": snap.rust_sidecar_modules_declared.len(),
            "modules_wired": snap.rust_sidecar_modules_wired.len(),
            "modules_mentioned_only": snap.rust_sidecar_modules_mentioned_only.len(),
            "orphan_candidates": snap.rust_sidecar_modules_orphan_candidates.len(),
        },
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });

    if llm_mode {
        let config = OllamaConfig {
            max_tokens: 1200,
            ..OllamaConfig::default()
        };
        let prompt = format!(
            "CONSULTA: {}\n\n{}\n\nRespondé la consulta usando SOLO este contexto medido.",
            body.query, context
        );
        match interpretation::ollama_generate(&config, REPO_SYSTEM_PROMPT, &prompt).await {
            Ok(answer) => {
                response["answer"] = serde_json::json!(answer);
                response["model"] = serde_json::json!(config.model);
                response["degraded"] = serde_json::Value::Null;
            }
            Err(e) => {
                info!("[RepoQuery] ollama failed: {}", e);
                response["answer"] = serde_json::Value::Null;
                response["degraded"] = serde_json::json!(format!("ollama unavailable: {}", e));
            }
        }
    }

    HttpResponse::Ok().json(response)
}

// NOTA: las rutas `/api/v1/predictions/repo/*` se registran dentro de
// `configure_predictions_with_state` como paths completos — un
// `web::scope` anidado bajo `/api/v1/predictions/*` devuelve 404
// porque colisiona con los resources ya registrados en ese prefijo.
