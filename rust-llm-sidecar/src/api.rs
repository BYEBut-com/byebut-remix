//! API HTTP — compatible con el protocolo Ollama (`/api/generate`,
//! `/api/chat`, `/api/embed`, `/api/tags`) + superficie propia
//! (`/api/v1/*` registry, usage, admin keys, métricas).
//!
//! Traducción de protocolos:
//! - /api/generate (no raw) → runner /v1/chat/completions (template
//!   instruct, igual que Ollama con raw=false). raw=true → /completion.
//! - /api/chat → runner /v1/chat/completions.
//! - /api/embed {input:[...]} → runner /v1/embeddings.
//! - Streaming: SSE de llama-server → NDJSON estilo Ollama.

use crate::models::{self, ModelEntry, ModelKind};
use crate::store;
use crate::AppState;
use actix_web::{web, HttpRequest, HttpResponse};
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Instant;

// --- Auth -------------------------------------------------------------------

/// Contexto de autenticación resuelto por el middleware.
#[derive(Clone)]
pub struct AuthCtx {
    pub key: String,
    pub plan: String,
}

/// Resuelve key → plan. DB gana sobre env. None = key inválida.
pub fn resolve_plan(key: &str, cfg: &crate::config::Config) -> Option<String> {
    if let Some(p) = store::key_plan(key) {
        return Some(p);
    }
    cfg.env_api_keys
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, p)| p.clone())
}

/// ¿Hay autenticación configurada? (env o DB con keys)
pub fn auth_required(cfg: &crate::config::Config) -> bool {
    !cfg.env_api_keys.is_empty() || !store::all_key_plans().is_empty()
}

pub fn auth_ctx(req: &HttpRequest, cfg: &crate::config::Config) -> AuthCtx {
    if !auth_required(cfg) {
        return AuthCtx {
            key: "anonymous".to_string(),
            plan: "internal".to_string(),
        };
    }
    let provided = req
        .headers()
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer ").map(str::to_string))
        .or_else(|| {
            req.headers()
                .get("x-api-key")
                .and_then(|v| v.to_str().ok())
                .map(str::to_string)
        });
    match provided.and_then(|k| resolve_plan(&k, cfg).map(|p| (k, p))) {
        Some((k, p)) => AuthCtx { key: k, plan: p },
        None => AuthCtx {
            key: "__invalid__".to_string(),
            plan: "none".to_string(),
        },
    }
}

/// Middleware: 401 si auth requerida y key inválida/ausente.
pub async fn auth_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    let public = matches!(
        req.path(),
        "/health"
            | "/live"
            | "/ready"
            | "/metrics"
            | "/api/tags"
            | "/api/v1/models"
            | "/api/v1/cache/stats"
            | "/api/v1/overview"
    );
    if public {
        return next.call(req).await;
    }
    let state = req
        .app_data::<web::Data<AppState>>()
        .map(|d| d.get_ref().clone());
    if let Some(state) = state {
        if auth_required(&state.cfg) {
            let ctx = auth_ctx(req.request(), &state.cfg);
            if ctx.plan == "none" {
                return Err(actix_web::error::ErrorUnauthorized(
                    "invalid or missing API key (Authorization: Bearer <key> o x-api-key)",
                ));
            }
        }
    }
    next.call(req).await
}

/// Chequeo de cuota diaria por plan. Devuelve Err(response) si excede.
pub(crate) fn check_quota(auth: &AuthCtx) -> Result<(), HttpResponse> {
    if let Some(limit) = store::plan_daily_limit(&auth.plan) {
        let usage = store::usage_today(&auth.key);
        if usage.requests >= limit {
            return Err(HttpResponse::TooManyRequests().json(json!({
                "error": format!("daily request limit reached for plan '{}' ({} req/day)", auth.plan, limit),
                "plan": auth.plan,
                "limit": limit,
                "used": usage.requests,
            })));
        }
    }
    Ok(())
}

fn record(
    auth: &AuthCtx,
    model: &str,
    endpoint: &str,
    pt: i64,
    ct: i64,
    start: Instant,
    status: &str,
) {
    store::bump_usage(&auth.key, pt, ct);
    store::log_request(
        &auth.key,
        model,
        endpoint,
        pt,
        ct,
        start.elapsed().as_millis() as i64,
        status,
    );
}

/// Variante con task_type — alimenta el routing aprendido
/// (`store::model_stats`). Usada en los paths de éxito donde el request
/// puede declarar `task_type`.
fn record_task(
    auth: &AuthCtx,
    model: &str,
    endpoint: &str,
    pt: i64,
    ct: i64,
    start: Instant,
    status: &str,
    task_type: Option<&str>,
) {
    store::bump_usage(&auth.key, pt, ct);
    store::log_request_typed(
        &auth.key,
        model,
        endpoint,
        pt,
        ct,
        start.elapsed().as_millis() as i64,
        status,
        task_type,
    );
}

// --- Endpoints públicos ------------------------------------------------------

pub async fn health(state: web::Data<AppState>) -> HttpResponse {
    let runners = state.pool.runner_count().await;
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "service": "rust-llm-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "runners_active": runners,
        "auth_required": auth_required(&state.cfg),
        "llama_bin": state.cfg.llama_bin,
    }))
}

pub async fn live() -> HttpResponse {
    HttpResponse::Ok().json(json!({"status": "alive"}))
}

pub async fn ready(state: web::Data<AppState>) -> HttpResponse {
    let ok = state.cfg.llama_bin.exists() || state.cfg.llama_bin == *"llama-server";
    if ok {
        HttpResponse::Ok().json(json!({"status": "ready"}))
    } else {
        HttpResponse::ServiceUnavailable().json(json!({
            "status": "not_ready",
            "reason": format!("llama-server binary not found at {}", state.cfg.llama_bin.display()),
        }))
    }
}

pub async fn metrics(state: web::Data<AppState>) -> HttpResponse {
    let start = state.started.elapsed().as_secs_f64();
    let runners = state.pool.runner_count().await;
    let body = rust_shared_modules::prometheus::render(&[
        (
            "byebut_llm_sidecar_uptime_seconds",
            "Uptime del LLM sidecar",
            start,
        ),
        (
            "byebut_llm_runners_active",
            "Runners llama-server activos",
            runners as f64,
        ),
    ]);
    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(body)
}

/// GET /api/tags — shape Ollama: {models:[{name,model,size,modified_at,...}]}
pub async fn tags(state: web::Data<AppState>) -> HttpResponse {
    let models = models::discover(&state.cfg);
    let running = state.pool.running().await;
    let list: Vec<Value> = models
        .iter()
        .map(|m| {
            json!({
                "name": m.name,
                "model": m.name,
                "modified_at": m.modified,
                "size": m.size_bytes,
                "digest": format!("sha256:{}", m.gguf_path.file_name().and_then(|f| f.to_str()).unwrap_or("").trim_start_matches("sha256-")),
                "details": {"family": "byebut", "parameter_size": "", "quantization_level": "Q4_K_M"},
                "byebut": {"kind": m.kind, "source": m.source, "runner_port": running.get(&m.gguf_path.to_string_lossy().to_string()).copied()},
            })
        })
        .collect();
    HttpResponse::Ok().json(json!({"models": list}))
}

/// GET /api/v1/models — registry detallado.
pub async fn list_models(state: web::Data<AppState>) -> HttpResponse {
    let models = models::discover(&state.cfg);
    let running = state.pool.running().await;
    HttpResponse::Ok().json(models::runner_states(&models, &running))
}

/// GET /api/v1/cache/stats — hits y entradas en cache SQLite.
pub async fn cache_stats() -> HttpResponse {
    HttpResponse::Ok().json(store::cache_stats())
}

/// GET /api/v1/overview — snapshot agregado de modelos, cache, UCB1 y runners.
pub async fn overview(state: web::Data<AppState>) -> HttpResponse {
    let models = models::discover(&state.cfg);
    let running = state.pool.running().await;
    let remote_configured: Vec<String> = models
        .iter()
        .filter(|m| {
            crate::remote::is_remote(&m.source)
                && crate::remote::provider_of(&m.source)
                    .and_then(crate::remote::config_for)
                    .is_some()
        })
        .map(|m| m.name.clone())
        .collect();
    let local_count = models
        .iter()
        .filter(|m| !crate::remote::is_remote(&m.source))
        .count();
    HttpResponse::Ok().json(json!({
        "service": "rust-llm-sidecar",
        "version": env!("CARGO_PKG_VERSION"),
        "uptime_seconds": state.started.elapsed().as_secs(),
        "disable_local_llm": state.cfg.disable_local_llm,
        "parallel_slots": state.cfg.parallel_slots,
        "runners_active": running.len(),
        "models_total": models.len(),
        "models_local": local_count,
        "remote_configured": remote_configured,
        "ucb1_learned_enabled": std::env::var("BYEBUT_LLM_LEARNED").ok().as_deref() != Some("off"),
        "cache": store::cache_stats(),
        "telemetry": store::recent_summary(),
        "endpoints": [
            "/health", "/live", "/ready", "/metrics",
            "/api/tags", "/api/generate", "/api/chat", "/api/embed",
            "/v1/models", "/v1/chat/completions", "/v1/embeddings",
            "/api/v1/route", "/api/v1/models", "/api/v1/cache/stats", "/api/v1/overview",
            "/api/v1/fusion/models", "/api/v1/fusion/session",
            "/api/v1/billing/plans", "/api/v1/billing/usage-cost"
        ]
    }))
}

// --- Inferencia ---------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct GenerateOptions {
    pub temperature: Option<f64>,
    pub top_p: Option<f64>,
    #[serde(rename = "top_k")]
    pub top_k: Option<u32>,
    #[serde(rename = "num_predict")]
    pub num_predict: Option<u32>,
    pub stop: Option<Value>,
}

#[derive(Debug, Deserialize)]
pub struct GenerateReq {
    pub model: String,
    pub prompt: String,
    #[serde(default)]
    pub system: Option<String>,
    #[serde(default)]
    pub stream: Option<bool>,
    #[serde(default)]
    pub raw: Option<bool>,
    #[serde(default)]
    pub options: Option<GenerateOptions>,
    /// task_type opcional para routing aprendido (se loguea en
    /// llm_requests.task_type). No afecta la inferencia.
    #[serde(default)]
    pub task_type: Option<String>,
}

fn resolve_model(state: &AppState, name: &str) -> Result<ModelEntry, HttpResponse> {
    let models = models::discover(&state.cfg);
    models::resolve(&models, name).cloned().ok_or_else(|| {
        HttpResponse::NotFound().json(json!({
            "error": format!("model '{}' not found", name),
            "available": models.iter().map(|m| m.name.clone()).collect::<Vec<_>>(),
        }))
    })
}

fn now_ts() -> String {
    chrono::Utc::now().to_rfc3339()
}

// --- Params del manifest (capa image.params de Ollama) ----------------------

fn dp_u64(model: &ModelEntry, key: &str) -> Option<u64> {
    model.default_params.as_ref()?.get(key)?.as_u64()
}
fn dp_f64(model: &ModelEntry, key: &str) -> Option<f64> {
    model.default_params.as_ref()?.get(key)?.as_f64()
}
fn dp_stop(model: &ModelEntry) -> Option<Vec<String>> {
    model
        .default_params
        .as_ref()?
        .get("stop")?
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
}

/// POST /api/generate — protocolo Ollama.
pub async fn generate(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<GenerateReq>,
) -> Result<HttpResponse, actix_web::Error> {
    let start = Instant::now();
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return Err(actix_web::error::ErrorUnauthorized("invalid API key"));
    }
    if let Err(resp) = check_quota(&auth) {
        return Ok(resp);
    }
    let model = match resolve_model(&state, &body.model) {
        Ok(m) => m,
        Err(r) => return Ok(r),
    };
    if model.kind == ModelKind::Embed {
        return Ok(HttpResponse::BadRequest().json(json!({
            "error": format!("model '{}' is an embedding model — use /api/embed", model.name)
        })));
    }
    if crate::remote::is_remote(&model.source) {
        return generate_remote(state, auth, model, &body, start).await;
    }
    let port = match state.pool.ensure(&model).await {
        Ok(p) => p,
        Err(e) => {
            record(&auth, &model.name, "generate", 0, 0, start, "runner_error");
            return Ok(HttpResponse::ServiceUnavailable().json(json!({"error": e})));
        }
    };
    let base = format!("http://127.0.0.1:{}", port);
    let stream = body.stream.unwrap_or(false);
    let raw = body.raw.unwrap_or(false);

    if !raw {
        // Path OpenAI chat (template instruct) — paridad con Ollama raw=false.
        return generate_via_chat(state, auth, model, port, &base, &body, stream, start).await;
    }

    // raw=true → /completion con prompt tal cual.
    let opts = body.options.as_ref();
    let payload = json!({
        "prompt": body.prompt,
        "n_predict": opts.and_then(|o| o.num_predict).map(|n| n as i64).unwrap_or(-1),
        "temperature": opts.and_then(|o| o.temperature).unwrap_or(0.7),
        "top_p": opts.and_then(|o| o.top_p).unwrap_or(0.9),
        "top_k": opts.and_then(|o| o.top_k).unwrap_or(40),
        "stream": stream,
        "stop": opts.and_then(|o| o.stop.clone()),
    });

    if stream {
        let resp = state
            .http
            .post(format!("{}/completion", base))
            .json(&payload)
            .send()
            .await;
        return match resp {
            Ok(r) if r.status().is_success() => {
                record(&auth, &model.name, "generate", 0, 0, start, "stream");
                Ok(stream_sse(
                    r,
                    StreamParse::Completion,
                    StreamEmit::Generate,
                    model.name.clone(),
                ))
            }
            Ok(r) => Ok(HttpResponse::BadGateway().json(json!({
                "error": format!("runner error {}", r.status())
            }))),
            Err(e) => Ok(HttpResponse::BadGateway().json(json!({"error": e.to_string()}))),
        };
    }

    match state
        .http
        .post(format!("{}/completion", base))
        .json(&payload)
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => {
            let v: Value = r.json().await.unwrap_or(json!({}));
            let content = v.get("content").and_then(|c| c.as_str()).unwrap_or("");
            let pt = v
                .get("tokens_evaluated")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            let ct = v
                .get("tokens_predicted")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            record_task(
                &auth,
                &model.name,
                "generate",
                pt,
                ct,
                start,
                "ok",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::Ok().json(json!({
                "model": model.name,
                "created_at": now_ts(),
                "response": content,
                "done": true,
                "done_reason": "stop",
                "prompt_eval_count": pt,
                "eval_count": ct,
                "total_duration": start.elapsed().as_nanos() as i64,
            })))
        }
        Ok(r) => {
            let status = r.status();
            let text = r.text().await.unwrap_or_default();
            record(&auth, &model.name, "generate", 0, 0, start, "runner_error");
            Ok(HttpResponse::BadGateway().json(json!({
                "error": format!("runner {}: {}", status, &text[..text.len().min(500)])
            })))
        }
        Err(e) => {
            record(&auth, &model.name, "generate", 0, 0, start, "error");
            Ok(HttpResponse::BadGateway().json(json!({"error": e.to_string()})))
        }
    }
}

/// /api/generate con template instruct → OpenAI chat completions.
async fn generate_via_chat(
    state: web::Data<AppState>,
    auth: AuthCtx,
    model: ModelEntry,
    port: u16,
    base: &str,
    body: &GenerateReq,
    stream: bool,
    start: Instant,
) -> Result<HttpResponse, actix_web::Error> {
    let _ = port;
    let opts = body.options.as_ref();
    // System prompt: el del request gana; si no hay, el del manifest
    // (byebut-mistral trae el system prompt canónico de ByeBut).
    let system = body.system.clone().or_else(|| model.system_prompt.clone());
    let mut messages = Vec::new();
    if let Some(sys) = &system {
        messages.push(json!({"role": "system", "content": sys}));
    }
    messages.push(json!({"role": "user", "content": body.prompt}));

    let max_tokens = opts
        .and_then(|o| o.num_predict)
        .map(|n| n as u64)
        .or_else(|| dp_u64(&model, "num_predict"))
        .unwrap_or(512);
    let temperature = opts
        .and_then(|o| o.temperature)
        .or_else(|| dp_f64(&model, "temperature"))
        .unwrap_or(0.7);
    let top_p = opts
        .and_then(|o| o.top_p)
        .or_else(|| dp_f64(&model, "top_p"))
        .unwrap_or(0.9);
    let top_k = opts
        .and_then(|o| o.top_k)
        .map(|n| n as u64)
        .or_else(|| dp_u64(&model, "top_k"));
    let stop = opts
        .and_then(|o| o.stop.clone())
        .or_else(|| dp_stop(&model).map(|v| json!(v)));

    let mut payload = json!({
        "model": model.name,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "top_p": top_p,
        "stream": stream,
    });
    if let Some(tk) = top_k {
        payload["top_k"] = json!(tk);
    }
    if let Some(s) = stop {
        payload["stop"] = s;
    }

    let resp = state
        .http
        .post(format!("{}/v1/chat/completions", base))
        .json(&payload)
        .send()
        .await;

    match resp {
        Ok(r) if r.status().is_success() => {
            if stream {
                record(&auth, &model.name, "generate", 0, 0, start, "stream");
                return Ok(stream_sse(
                    r,
                    StreamParse::Chat,
                    StreamEmit::Generate,
                    model.name.clone(),
                ));
            }
            let v: Value = r.json().await.unwrap_or(json!({}));
            let content = v
                .pointer("/choices/0/message/content")
                .and_then(|c| c.as_str())
                .unwrap_or("");
            let usage = v.get("usage").cloned().unwrap_or(json!({}));
            let pt = usage
                .get("prompt_tokens")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            let ct = usage
                .get("completion_tokens")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            record_task(
                &auth,
                &model.name,
                "generate",
                pt,
                ct,
                start,
                "ok",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::Ok().json(json!({
                "model": model.name,
                "created_at": now_ts(),
                "response": content,
                "done": true,
                "done_reason": "stop",
                "prompt_eval_count": pt,
                "eval_count": ct,
            })))
        }
        Ok(r) => {
            let status = r.status();
            let text = r.text().await.unwrap_or_default();
            record(&auth, &model.name, "generate", 0, 0, start, "runner_error");
            Ok(HttpResponse::BadGateway().json(json!({
                "error": format!("runner {}: {}", status, &text[..text.len().min(500)])
            })))
        }
        Err(e) => {
            record(&auth, &model.name, "generate", 0, 0, start, "error");
            Ok(HttpResponse::BadGateway().json(json!({"error": e.to_string()})))
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Deserialize)]
pub struct ChatReq {
    pub model: String,
    pub messages: Vec<ChatMessage>,
    #[serde(default)]
    pub stream: Option<bool>,
    #[serde(default)]
    pub options: Option<GenerateOptions>,
    /// task_type opcional para routing aprendido.
    #[serde(default)]
    pub task_type: Option<String>,
}

/// POST /api/chat — protocolo Ollama → /v1/chat/completions del runner.
pub async fn chat(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<ChatReq>,
) -> Result<HttpResponse, actix_web::Error> {
    let start = Instant::now();
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return Err(actix_web::error::ErrorUnauthorized("invalid API key"));
    }
    if let Err(resp) = check_quota(&auth) {
        return Ok(resp);
    }
    let model = match resolve_model(&state, &body.model) {
        Ok(m) => m,
        Err(r) => return Ok(r),
    };
    if model.kind == ModelKind::Embed {
        return Ok(HttpResponse::BadRequest().json(json!({
            "error": format!("model '{}' is an embedding model — use /api/embed", model.name)
        })));
    }
    if crate::remote::is_remote(&model.source) {
        return chat_remote(state, auth, model, &body, start).await;
    }
    let port = match state.pool.ensure(&model).await {
        Ok(p) => p,
        Err(e) => {
            record(&auth, &model.name, "chat", 0, 0, start, "runner_error");
            return Ok(HttpResponse::ServiceUnavailable().json(json!({"error": e})));
        }
    };
    let base = format!("http://127.0.0.1:{}", port);
    let stream = body.stream.unwrap_or(false);
    let opts = body.options.as_ref();

    let mut messages: Vec<Value> = body
        .messages
        .iter()
        .map(|m| json!({"role": m.role, "content": m.content}))
        .collect();
    // Si el request no trae system message, inyectar el del manifest
    // (byebut-mistral = system prompt canónico de ByeBut).
    if !messages
        .iter()
        .any(|m| m.get("role").and_then(|r| r.as_str()) == Some("system"))
    {
        if let Some(sys) = &model.system_prompt {
            messages.insert(0, json!({"role": "system", "content": sys}));
        }
    }
    let max_tokens = opts
        .and_then(|o| o.num_predict)
        .map(|n| n as u64)
        .or_else(|| dp_u64(&model, "num_predict"))
        .unwrap_or(512);
    let temperature = opts
        .and_then(|o| o.temperature)
        .or_else(|| dp_f64(&model, "temperature"))
        .unwrap_or(0.7);
    let top_p = opts
        .and_then(|o| o.top_p)
        .or_else(|| dp_f64(&model, "top_p"))
        .unwrap_or(0.9);
    let top_k = opts
        .and_then(|o| o.top_k)
        .map(|n| n as u64)
        .or_else(|| dp_u64(&model, "top_k"));
    let stop = opts
        .and_then(|o| o.stop.clone())
        .or_else(|| dp_stop(&model).map(|v| json!(v)));

    let mut payload = json!({
        "model": model.name,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "top_p": top_p,
        "stream": stream,
    });
    if let Some(tk) = top_k {
        payload["top_k"] = json!(tk);
    }
    if let Some(s) = stop {
        payload["stop"] = s;
    }

    let resp = state
        .http
        .post(format!("{}/v1/chat/completions", base))
        .json(&payload)
        .send()
        .await;

    match resp {
        Ok(r) if r.status().is_success() => {
            if stream {
                record(&auth, &model.name, "chat", 0, 0, start, "stream");
                return Ok(stream_sse(
                    r,
                    StreamParse::Chat,
                    StreamEmit::Chat,
                    model.name.clone(),
                ));
            }
            let v: Value = r.json().await.unwrap_or(json!({}));
            let content = v
                .pointer("/choices/0/message/content")
                .and_then(|c| c.as_str())
                .unwrap_or("");
            let usage = v.get("usage").cloned().unwrap_or(json!({}));
            let pt = usage
                .get("prompt_tokens")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            let ct = usage
                .get("completion_tokens")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            record_task(
                &auth,
                &model.name,
                "chat",
                pt,
                ct,
                start,
                "ok",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::Ok().json(json!({
                "model": model.name,
                "created_at": now_ts(),
                "message": {"role": "assistant", "content": content},
                "done": true,
                "done_reason": "stop",
                "prompt_eval_count": pt,
                "eval_count": ct,
            })))
        }
        Ok(r) => {
            let status = r.status();
            let text = r.text().await.unwrap_or_default();
            record(&auth, &model.name, "chat", 0, 0, start, "runner_error");
            Ok(HttpResponse::BadGateway().json(json!({
                "error": format!("runner {}: {}", status, &text[..text.len().min(500)])
            })))
        }
        Err(e) => {
            record(&auth, &model.name, "chat", 0, 0, start, "error");
            Ok(HttpResponse::BadGateway().json(json!({"error": e.to_string()})))
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct EmbedReq {
    pub model: String,
    /// string u array de strings (Ollama acepta ambos).
    pub input: Value,
    /// task_type opcional para routing aprendido.
    #[serde(default)]
    pub task_type: Option<String>,
}

/// POST /api/embed — {model, input} → {embeddings:[[...]]}
pub async fn embed(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<EmbedReq>,
) -> Result<HttpResponse, actix_web::Error> {
    let start = Instant::now();
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return Err(actix_web::error::ErrorUnauthorized("invalid API key"));
    }
    if let Err(resp) = check_quota(&auth) {
        return Ok(resp);
    }
    let model = match resolve_model(&state, &body.model) {
        Ok(m) => m,
        Err(r) => return Ok(r),
    };
    if model.kind != ModelKind::Embed {
        return Ok(HttpResponse::BadRequest().json(json!({
            "error": format!("model '{}' is a chat model — use /api/generate or /api/chat", model.name)
        })));
    }
    let inputs: Vec<String> = match &body.input {
        Value::String(s) => vec![s.clone()],
        Value::Array(a) => a
            .iter()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect(),
        _ => Vec::new(),
    };
    if inputs.is_empty() {
        return Ok(
            HttpResponse::BadRequest().json(json!({"error": "input must be string or array"}))
        );
    }
    if crate::remote::is_remote(&model.source) {
        let n = inputs.len() as i64;
        return match remote_embed_raw(&state, &model, &inputs).await {
            Ok(v) => {
                let embeddings: Vec<Value> = v
                    .get("data")
                    .and_then(|d| d.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|item| item.get("embedding").cloned())
                            .collect()
                    })
                    .unwrap_or_default();
                record_task(
                    &auth,
                    &model.name,
                    "embed",
                    n,
                    0,
                    start,
                    "ok",
                    body.task_type.as_deref(),
                );
                Ok(HttpResponse::Ok().json(json!({
                    "model": model.name,
                    "embeddings": embeddings,
                })))
            }
            Err(e) => {
                record_task(
                    &auth,
                    &model.name,
                    "embed",
                    0,
                    0,
                    start,
                    "remote_error",
                    body.task_type.as_deref(),
                );
                Ok(HttpResponse::BadGateway().json(json!({"error": e})))
            }
        };
    }
    let port = match state.pool.ensure(&model).await {
        Ok(p) => p,
        Err(e) => {
            record_task(
                &auth,
                &model.name,
                "embed",
                0,
                0,
                start,
                "runner_error",
                body.task_type.as_deref(),
            );
            return Ok(HttpResponse::ServiceUnavailable().json(json!({"error": e})));
        }
    };
    let base = format!("http://127.0.0.1:{}", port);
    let payload = json!({"model": model.name, "input": inputs});

    let out = state
        .http
        .post(format!("{}/v1/embeddings", base))
        .json(&payload)
        .send()
        .await;
    match out {
        Ok(r) if r.status().is_success() => {
            let v: Value = r.json().await.unwrap_or(json!({}));
            let embeddings: Vec<Value> = v
                .get("data")
                .and_then(|d| d.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|item| item.get("embedding").cloned())
                        .collect()
                })
                .unwrap_or_default();
            record_task(
                &auth,
                &model.name,
                "embed",
                inputs.len() as i64,
                0,
                start,
                "ok",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::Ok().json(json!({
                "model": model.name,
                "embeddings": embeddings,
            })))
        }
        Ok(r) => {
            let status = r.status();
            let text = r.text().await.unwrap_or_default();
            record_task(
                &auth,
                &model.name,
                "embed",
                0,
                0,
                start,
                "runner_error",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::BadGateway().json(json!({
                "error": format!("runner {}: {}", status, &text[..text.len().min(500)])
            })))
        }
        Err(e) => {
            record_task(
                &auth,
                &model.name,
                "embed",
                0,
                0,
                start,
                "error",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::BadGateway().json(json!({"error": e.to_string()})))
        }
    }
}

// --- Usage / admin ------------------------------------------------------------

/// GET /api/v1/usage — consumo del día (y rango) de la key autenticada.
pub async fn usage(req: HttpRequest, state: web::Data<AppState>) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    let today = store::usage_today(&auth.key);
    HttpResponse::Ok().json(json!({
        "key": auth.key,
        "plan": auth.plan,
        "daily_limit": store::plan_daily_limit(&auth.plan),
        "today": today,
        "history": store::usage_range(&auth.key, 7),
    }))
}

fn admin_ok(req: &HttpRequest, cfg: &crate::config::Config) -> bool {
    let Some(expected) = &cfg.admin_key else {
        return false; // sin admin key configurada → admin deshabilitado
    };
    req.headers()
        .get("x-admin-key")
        .and_then(|v| v.to_str().ok())
        == Some(expected.as_str())
}

#[derive(Debug, Deserialize)]
pub struct AdminKeyReq {
    pub key: String,
    #[serde(default = "default_plan")]
    pub plan: String,
}
fn default_plan() -> String {
    "pro".to_string()
}

/// POST /api/v1/admin/keys {key, plan}
pub async fn admin_create_key(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<AdminKeyReq>,
) -> HttpResponse {
    if !admin_ok(&req, &state.cfg) {
        return HttpResponse::Forbidden()
            .json(json!({"error": "admin key required (x-admin-key)"}));
    }
    if body.key.trim().is_empty() {
        return HttpResponse::BadRequest().json(json!({"error": "key required"}));
    }
    store::upsert_key(body.key.trim(), &body.plan);
    HttpResponse::Ok().json(json!({"created": true, "key": body.key, "plan": body.plan}))
}

/// GET /api/v1/admin/keys
pub async fn admin_list_keys(req: HttpRequest, state: web::Data<AppState>) -> HttpResponse {
    if !admin_ok(&req, &state.cfg) {
        return HttpResponse::Forbidden()
            .json(json!({"error": "admin key required (x-admin-key)"}));
    }
    HttpResponse::Ok().json(json!({"keys": store::all_key_plans()}))
}

/// DELETE /api/v1/admin/keys/{key}
pub async fn admin_delete_key(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
) -> HttpResponse {
    if !admin_ok(&req, &state.cfg) {
        return HttpResponse::Forbidden()
            .json(json!({"error": "admin key required (x-admin-key)"}));
    }
    let deleted = store::delete_key(&path);
    HttpResponse::Ok().json(json!({"deleted": deleted, "key": path.into_inner()}))
}

// --- OpenAI-compatible /v1 ----------------------------------------------------
// Permite que ExternalLlmClient (y cualquier tool OpenAI-compatible) use
// el sidecar como si fuera OpenAI: EXTERNAL_LLM_URL=http://127.0.0.1:8092/v1

/// GET /v1/models — shape OpenAI.
pub async fn openai_models(state: web::Data<AppState>) -> HttpResponse {
    let models = models::discover(&state.cfg);
    let data: Vec<Value> = models
        .iter()
        .map(|m| {
            json!({
                "id": m.name,
                "object": "model",
                "created": 0,
                "owned_by": "byebut",
            })
        })
        .collect();
    HttpResponse::Ok().json(json!({"object": "list", "data": data}))
}

#[derive(Debug, Deserialize)]
pub struct OpenAiChatReq {
    pub model: String,
    pub messages: Vec<ChatMessage>,
    #[serde(default)]
    pub max_tokens: Option<u32>,
    #[serde(default)]
    pub temperature: Option<f64>,
    #[serde(default)]
    pub top_p: Option<f64>,
    #[serde(default)]
    pub stream: Option<bool>,
    #[serde(default)]
    pub stop: Option<Value>,
    /// task_type opcional para routing aprendido (no es parte del shape
    /// OpenAI estándar; se ignora si el cliente no lo envía).
    #[serde(default)]
    pub task_type: Option<String>,
}

/// POST /v1/chat/completions — OpenAI shape in/out.
pub async fn openai_chat_completions(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<OpenAiChatReq>,
) -> Result<HttpResponse, actix_web::Error> {
    let start = Instant::now();
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return Err(actix_web::error::ErrorUnauthorized("invalid API key"));
    }
    if let Err(resp) = check_quota(&auth) {
        return Ok(resp);
    }
    let model = match resolve_model(&state, &body.model) {
        Ok(m) => m,
        Err(r) => return Ok(r),
    };
    if model.kind == ModelKind::Embed {
        return Ok(HttpResponse::BadRequest().json(json!({
            "error": {"message": format!("model '{}' is an embedding model", model.name), "type": "invalid_request_error"}
        })));
    }
    if crate::remote::is_remote(&model.source) {
        return openai_chat_remote(state, auth, model, &body, start).await;
    }
    let port = match state.pool.ensure(&model).await {
        Ok(p) => p,
        Err(e) => {
            record(
                &auth,
                &model.name,
                "openai_chat",
                0,
                0,
                start,
                "runner_error",
            );
            return Ok(HttpResponse::ServiceUnavailable().json(json!({
                "error": {"message": e, "type": "server_error"}
            })));
        }
    };
    let base = format!("http://127.0.0.1:{}", port);
    let stream = body.stream.unwrap_or(false);

    let mut messages: Vec<Value> = body
        .messages
        .iter()
        .map(|m| json!({"role": m.role, "content": m.content}))
        .collect();
    if !messages
        .iter()
        .any(|m| m.get("role").and_then(|r| r.as_str()) == Some("system"))
    {
        if let Some(sys) = &model.system_prompt {
            messages.insert(0, json!({"role": "system", "content": sys}));
        }
    }

    let mut payload = json!({
        "model": model.name,
        "messages": messages,
        "max_tokens": body.max_tokens.map(|n| n as u64)
            .or_else(|| dp_u64(&model, "num_predict")).unwrap_or(512),
        "temperature": body.temperature
            .or_else(|| dp_f64(&model, "temperature")).unwrap_or(0.7),
        "top_p": body.top_p
            .or_else(|| dp_f64(&model, "top_p")).unwrap_or(0.9),
        "stream": stream,
    });
    if let Some(tk) = body
        .stop
        .clone()
        .or_else(|| dp_stop(&model).map(|v| json!(v)))
    {
        payload["stop"] = tk;
    }
    if let Some(tk) = dp_u64(&model, "top_k") {
        payload["top_k"] = json!(tk);
    }

    let resp = state
        .http
        .post(format!("{}/v1/chat/completions", base))
        .json(&payload)
        .send()
        .await;

    match resp {
        Ok(r) if r.status().is_success() => {
            if stream {
                record(&auth, &model.name, "openai_chat", 0, 0, start, "stream");
                return Ok(stream_openai_sse(r, model.name.clone()));
            }
            let mut v: Value = r.json().await.unwrap_or(json!({}));
            // llama-server devuelve el path del blob en `model`; normalizamos
            // al nombre público del modelo para que el shape OpenAI sea limpio.
            if let Some(obj) = v.as_object_mut() {
                obj.insert("model".to_string(), json!(model.name));
            }
            let usage = v.get("usage").cloned().unwrap_or(json!({}));
            let pt = usage
                .get("prompt_tokens")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            let ct = usage
                .get("completion_tokens")
                .and_then(|t| t.as_i64())
                .unwrap_or(0);
            record_task(
                &auth,
                &model.name,
                "openai_chat",
                pt,
                ct,
                start,
                "ok",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::Ok().json(v))
        }
        Ok(r) => {
            let status = r.status();
            let text = r.text().await.unwrap_or_default();
            record(
                &auth,
                &model.name,
                "openai_chat",
                0,
                0,
                start,
                "runner_error",
            );
            Ok(HttpResponse::BadGateway().json(json!({
                "error": {"message": format!("runner {}: {}", status, &text[..text.len().min(500)]), "type": "server_error"}
            })))
        }
        Err(e) => {
            record(&auth, &model.name, "openai_chat", 0, 0, start, "error");
            Ok(HttpResponse::BadGateway().json(json!({
                "error": {"message": e.to_string(), "type": "server_error"}
            })))
        }
    }
}

/// POST /v1/embeddings — OpenAI shape (pasa directo al runner).
pub async fn openai_embeddings(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<EmbedReq>,
) -> Result<HttpResponse, actix_web::Error> {
    let start = Instant::now();
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return Err(actix_web::error::ErrorUnauthorized("invalid API key"));
    }
    if let Err(resp) = check_quota(&auth) {
        return Ok(resp);
    }
    let model = match resolve_model(&state, &body.model) {
        Ok(m) => m,
        Err(r) => return Ok(r),
    };
    let inputs: Vec<String> = match &body.input {
        Value::String(s) => vec![s.clone()],
        Value::Array(a) => a
            .iter()
            .filter_map(|v| v.as_str().map(String::from))
            .collect(),
        _ => Vec::new(),
    };
    if crate::remote::is_remote(&model.source) {
        let n = inputs.len() as i64;
        return match remote_embed_raw(&state, &model, &inputs).await {
            Ok(mut v) => {
                if let Some(obj) = v.as_object_mut() {
                    obj.insert("model".to_string(), json!(model.name));
                }
                record_task(
                    &auth,
                    &model.name,
                    "openai_embed",
                    n,
                    0,
                    start,
                    "ok",
                    body.task_type.as_deref(),
                );
                Ok(HttpResponse::Ok().json(v))
            }
            Err(e) => {
                record(
                    &auth,
                    &model.name,
                    "openai_embed",
                    0,
                    0,
                    start,
                    "remote_error",
                );
                Ok(HttpResponse::BadGateway().json(json!({
                    "error": {"message": e, "type": "server_error"}
                })))
            }
        };
    }
    let port = match state.pool.ensure(&model).await {
        Ok(p) => p,
        Err(e) => {
            record(
                &auth,
                &model.name,
                "openai_embed",
                0,
                0,
                start,
                "runner_error",
            );
            return Ok(HttpResponse::ServiceUnavailable().json(json!({
                "error": {"message": e, "type": "server_error"}
            })));
        }
    };
    let payload = json!({"model": model.name, "input": inputs});
    let out = state
        .http
        .post(format!("http://127.0.0.1:{}/v1/embeddings", port))
        .json(&payload)
        .send()
        .await;
    match out {
        Ok(r) if r.status().is_success() => {
            let mut v: Value = r.json().await.unwrap_or(json!({}));
            if let Some(obj) = v.as_object_mut() {
                obj.insert("model".to_string(), json!(model.name));
            }
            record_task(
                &auth,
                &model.name,
                "openai_embed",
                inputs.len() as i64,
                0,
                start,
                "ok",
                body.task_type.as_deref(),
            );
            Ok(HttpResponse::Ok().json(v))
        }
        Ok(r) => {
            let status = r.status();
            let text = r.text().await.unwrap_or_default();
            record(
                &auth,
                &model.name,
                "openai_embed",
                0,
                0,
                start,
                "runner_error",
            );
            Ok(HttpResponse::BadGateway().json(json!({
                "error": {"message": format!("runner {}: {}", status, &text[..text.len().min(500)]), "type": "server_error"}
            })))
        }
        Err(e) => {
            record(&auth, &model.name, "openai_embed", 0, 0, start, "error");
            Ok(HttpResponse::BadGateway().json(json!({
                "error": {"message": e.to_string(), "type": "server_error"}
            })))
        }
    }
}

// --- Routing por agente --------------------------------------------------------

/// Tabla de routing: task_type/dominio → modelo preferido.
/// Se puede override por env BYEBUT_LLM_ROUTE_<KEY> o por request.
fn route_table() -> Vec<(&'static str, &'static str)> {
    // Solo modelos REMOTOS vivos (Groq + Gemini free) — llama.cpp está
    // muerto permanente; un route a modelo local = error seguro.
    // Orden: primer match gana — los patrones específicos van primero.
    vec![
        ("code_generation", "openai/gpt-oss-120b"),
        ("code_analysis", "openai/gpt-oss-120b"),
        ("compiler_fix", "openai/gpt-oss-120b"),
        ("repair", "openai/gpt-oss-120b"),
        ("code", "openai/gpt-oss-120b"),
        ("embed", "gemini-embedding-001"),
        ("embeddings", "gemini-embedding-001"),
        ("rag", "gemini-embedding-001"),
        // Documentos y auditorías = el core del producto → el mejor free.
        ("audit", "gemini-3.6-flash"),
        ("document", "gemini-3.6-flash"),
        ("report", "gemini-3.6-flash"),
        ("analysis", "gemini-3.6-flash"),
        ("summary", "gemini-flash-lite-latest"),
        ("classification", "gemini-flash-lite-latest"),
        ("marketing", "gemini-3.6-flash"),
        ("chat", "gemini-3.6-flash"),
        ("general", "gemini-3.6-flash"),
    ]
}

/// Lógica de routing reutilizable — usada por el endpoint /api/v1/route
/// y por los handlers de inferencia para routing transparente.
pub fn route_model_internal(
    cfg: &crate::config::Config,
    key: &str,
    explicit_model: Option<&str>,
) -> (Option<String>, &'static str, Option<serde_json::Value>) {
    let key_lower = key.to_lowercase();

    // 1) Env override explícito: BYEBUT_LLM_ROUTE_<TASK_TYPE>
    let env_key = format!("BYEBUT_LLM_ROUTE_{}", key.to_uppercase().replace('-', "_"));
    let mut model_name = std::env::var(&env_key).ok();

    // 2) Request explícito
    if model_name.is_none() {
        model_name = explicit_model.map(str::to_string);
    }

    // 3) Routing aprendido UCB1: stats de llm_requests por task_type
    //    (endpoint inference real, no decisiones "route").
    //
    //    Score por brazo (modelo candidato):
    //      composite = ok_rate - LAT_W * avg_latency_ms   ∈ ~[-1, 1]
    //      bonus     = UCB_C * sqrt(ln(N_total) / n_i)    exploración
    //    Brazos sin muestras (n=0) se exploran primero — el router
    //    cicla por los candidatos hasta que cada uno genera datos.
    //    Gana sobre la tabla estática solo si hay muestras suficientes
    //    en el task_type — cold-start cae a la tabla.
    //    Kill switch: BYEBUT_LLM_LEARNED=off.
    let mut reason = "route_table";
    let mut ucb_debug: Option<serde_json::Value> = None;
    if model_name.is_none() && std::env::var("BYEBUT_LLM_LEARNED").ok().as_deref() != Some("off") {
        const OK_W: f64 = 1.0;
        const LAT_W: f64 = 0.0002; // 5s de latencia ≈ -1.0 de score
        const UCB_C: f64 = 0.5;
        let min_samples = std::env::var("BYEBUT_LLM_LEARNED_MIN_SAMPLES")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(10);
        let stats = store::model_stats(&key_lower);
        let total_n: i64 = stats.iter().map(|s| s.1).sum();
        if total_n >= min_samples {
            // Brazos candidatos: solo modelos remotos chat CON API key
            // configurada (los que realmente pueden recibir tráfico).
            let models = models::discover(cfg);
            let mut arms: Vec<String> = models
                .iter()
                .filter(|m| {
                    m.kind == ModelKind::Chat
                        && crate::remote::is_remote(&m.source)
                        && crate::remote::provider_of(&m.source)
                            .and_then(crate::remote::config_for)
                            .is_some()
                })
                .map(|m| m.name.clone())
                .collect();
            arms.sort();
            arms.dedup();
            // Cooldown por fallos: apartamos brazos con >=3 muestras y ok_rate < 20%
            // mientras existan alternativas sanas.
            let mut cooldown_skipped: Vec<String> = Vec::new();
            let healthy_arms: Vec<String> = arms
                .iter()
                .filter(|arm| {
                    let cooled = stats
                        .iter()
                        .find(|s| &s.0 == *arm)
                        .map(|s| s.1 >= 3 && s.2 < 0.2)
                        .unwrap_or(false);
                    if cooled {
                        cooldown_skipped.push((*arm).clone());
                    }
                    !cooled
                })
                .cloned()
                .collect();
            let candidate_arms = if healthy_arms.is_empty() {
                arms
            } else {
                healthy_arms
            };
            let n_total = (total_n + 1) as f64;
            let ln_n = n_total.ln();
            // Brazos nunca probados para este task_type → exploración
            // prioritaria (round-robin estable por orden de `candidate_arms`).
            if let Some(unplayed) = candidate_arms
                .iter()
                .find(|a| !stats.iter().any(|s| &s.0 == *a && s.1 > 0))
            {
                model_name = Some(unplayed.clone());
                reason = "learned_ucb1_explore";
                ucb_debug = Some(json!({
                    "arm": unplayed,
                    "samples": 0,
                    "score": "unplayed_priority",
                    "cooldown_skipped": cooldown_skipped,
                }));
            } else {
                let mut best: Option<(String, f64, i64, f64, f64)> = None;
                for arm in &candidate_arms {
                    let st = stats.iter().find(|s| &s.0 == arm);
                    let (n, ok_rate, avg_lat, _tok) = st
                        .map(|s| (s.1, s.2, s.3, s.4))
                        .unwrap_or((0, 0.0, 0.0, 0.0));
                    let err_penalty = if n >= 2 && ok_rate < 0.5 {
                        -1.5 * (1.0 - ok_rate)
                    } else {
                        0.0
                    };
                    let composite = OK_W * ok_rate - LAT_W * avg_lat + err_penalty;
                    let bonus = UCB_C * (ln_n / (n.max(1) as f64)).sqrt();
                    let score = composite + bonus;
                    if best.as_ref().map(|b| score > b.1).unwrap_or(true) {
                        best = Some((arm.clone(), score, n, ok_rate, avg_lat));
                    }
                }
                if let Some((m, score, n, ok_rate, avg_lat)) = best {
                    model_name = Some(m.clone());
                    reason = "learned_ucb1";
                    ucb_debug = Some(json!({
                        "arm": m, "score": score, "samples": n,
                        "ok_rate": ok_rate, "avg_latency_ms": avg_lat,
                        "cooldown_skipped": cooldown_skipped,
                    }));
                }
            }
        }
    }

    // 4) Tabla por task_type → substring match
    if model_name.is_none() {
        for (pat, model) in route_table() {
            if key_lower.contains(pat) {
                model_name = Some(model.to_string());
                break;
            }
        }
    }

    (model_name, reason, ucb_debug)
}

/// POST /api/v1/route {task_type|domain|agent, hint?} → modelo sugerido.
/// Registra la decisión para learning (qué modelo rindió por tipo).
pub async fn route_model(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<Value>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    let key = body
        .get("task_type")
        .or_else(|| body.get("domain"))
        .or_else(|| body.get("agent"))
        .and_then(|v| v.as_str())
        .unwrap_or("general");
    let env_key = format!("BYEBUT_LLM_ROUTE_{}", key.to_uppercase().replace('-', "_"));
    let explicit_model = body.get("model").and_then(|v| v.as_str());

    let (model_name, reason, ucb_debug) = route_model_internal(&state.cfg, key, explicit_model);

    // Default: env override → gemini-3.6-flash (free, bueno) → primer
    // chat remoto → primer chat que exista. Nunca un modelo local muerto.
    let models = models::discover(&state.cfg);
    let default_chat = std::env::var("BYEBUT_LLM_DEFAULT_MODEL")
        .ok()
        .and_then(|n| models::resolve(&models, &n).map(|m| m.name.clone()))
        .or_else(|| models::resolve(&models, "gemini-3.6-flash").map(|m| m.name.clone()))
        .or_else(|| {
            models
                .iter()
                .find(|m| m.kind == ModelKind::Chat && crate::remote::is_remote(&m.source))
                .map(|m| m.name.clone())
        })
        .or_else(|| {
            models
                .iter()
                .find(|m| m.kind == ModelKind::Chat)
                .map(|m| m.name.clone())
        });
    let chosen = model_name
        .and_then(|n| models::resolve(&models, &n).map(|m| m.name.clone()))
        .or(default_chat.clone());

    let Some(chosen) = chosen else {
        return HttpResponse::ServiceUnavailable().json(json!({
            "error": "no chat models available"
        }));
    };

    // Log de decisión para learning (qué modelo se eligió por qué task).
    store::log_request_typed(&auth.key, &chosen, "route", 0, 0, 0, "ok", Some(key));

    let mut resp = json!({
        "task_type": key,
        "model": chosen,
        "reason": if std::env::var(&env_key).is_ok() { "env_override" }
            else if body.get("model").is_some() { "request" }
            else { reason },
        "available_models": models.iter().map(|m| m.name.clone()).collect::<Vec<_>>(),
    });
    if let Some(d) = ucb_debug {
        resp["ucb"] = d;
    }
    HttpResponse::Ok().json(resp)
}

/// Helper para routing transparente en handlers de inferencia.
/// Extrae task_type/domain/agent del request y retorna el modelo a usar.
/// Si el request ya especifica `model`, retorna None (respetar elección).
///
/// Uso en handlers:
/// ```rust
/// let body = json!({"model": "gpt-4", ...});
/// if let Some(routed_model) = resolve_model_from_request(&state.cfg, &body, req.headers()) {
///     body["model"] = json!(routed_model);
/// }
/// ```
pub fn resolve_model_from_request(
    cfg: &crate::config::Config,
    body: &Value,
    headers: &actix_web::http::header::HeaderMap,
) -> Option<String> {
    // Si el cliente ya especificó modelo, respetar
    if body.get("model").is_some() {
        return None;
    }

    // Extraer task_type de headers o body
    let key = headers
        .get("x-task-type")
        .or_else(|| headers.get("x-domain"))
        .or_else(|| headers.get("x-agent"))
        .and_then(|v| v.to_str().ok())
        .or_else(|| {
            body.get("task_type")
                .or_else(|| body.get("domain"))
                .or_else(|| body.get("agent"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("general");

    let (model_name, _reason, _ucb_debug) = route_model_internal(cfg, key, None);
    model_name
}

/// Stream SSE del runner → OpenAI SSE chunks + `data: [DONE]`.
fn stream_openai_sse(resp: reqwest::Response, model: String) -> HttpResponse {
    let byte_stream = resp.bytes_stream();
    let s = async_stream::stream! {
        let mut pending = String::new();
        let mut byte_stream = byte_stream;
        let mut chunk_id = 0u64;
        while let Some(chunk) = byte_stream.next().await {
            match chunk {
                Ok(bytes) => {
                    pending.push_str(&String::from_utf8_lossy(&bytes));
                    while let Some(pos) = pending.find("\n\n") {
                        let event: String = pending.drain(..pos + 2).collect();
                        for line in event.lines() {
                            let Some(data) = line.strip_prefix("data:") else { continue };
                            let data = data.trim();
                            if data.is_empty() { continue }
                            if data == "[DONE]" {
                                yield Ok::<_, std::io::Error>(actix_web::web::Bytes::from_static(b"data: [DONE]\n\n"));
                                return;
                            }
                            let Ok(v) = serde_json::from_str::<Value>(data) else { continue };
                            let content = v.pointer("/choices/0/delta/content").and_then(|c| c.as_str()).unwrap_or("");
                            let finish = v.pointer("/choices/0/finish_reason").and_then(|f| f.as_str()).map(str::to_string);
                            chunk_id += 1;
                            let out = json!({
                                "id": format!("chatcmpl-{}", chunk_id),
                                "object": "chat.completion.chunk",
                                "created": chrono::Utc::now().timestamp(),
                                "model": model,
                                "choices": [{
                                    "index": 0,
                                    "delta": if content.is_empty() { json!({}) } else { json!({"content": content}) },
                                    "finish_reason": finish,
                                }],
                            });
                            yield Ok::<_, std::io::Error>(actix_web::web::Bytes::from(format!("data: {}\n\n", out)));
                        }
                    }
                }
                Err(e) => {
                    yield Err(std::io::Error::other(e.to_string()));
                    return;
                }
            }
        }
        yield Ok::<_, std::io::Error>(actix_web::web::Bytes::from_static(b"data: [DONE]\n\n"));
    };
    HttpResponse::Ok()
        .content_type("text/event-stream")
        .insert_header(("Cache-Control", "no-cache"))
        .streaming(s)
}

// --- Streaming SSE → NDJSON ---------------------------------------------------

#[derive(Clone, Copy)]
enum StreamParse {
    /// /completion: {"content": "...", ...}
    Completion,
    /// /v1/chat/completions: {"choices":[{"delta":{"content":"..."}}]}
    Chat,
}

#[derive(Clone, Copy)]
enum StreamEmit {
    /// Shape Ollama /api/generate: {"response": "...", "done": ...}
    Generate,
    /// Shape Ollama /api/chat: {"message":{"content":"..."}, "done": ...}
    Chat,
}

/// Convierte el stream SSE del runner a NDJSON estilo Ollama.
/// `parse` define cómo extraer el delta del evento SSE; `emit` define
/// la shape Ollama de salida (generate ≠ chat aunque ambos parseen
/// chat completions).
// --- Cache de respuestas (semantic gate) -------------------------------------

fn llm_cache_enabled() -> bool {
    std::env::var("BYEBUT_LLM_CACHE")
        .map(|v| !matches!(v.trim(), "0" | "off" | "false" | "no"))
        .unwrap_or(true)
}

/// Cache key normalizada: endpoint + modelo + contenido (lowercase,
/// whitespace colapsado, truncado). Respuestas idénticas a la misma
/// pregunta no vuelven a gastar tokens.
fn cache_key(endpoint: &str, model: &str, content: &str) -> String {
    let norm = content
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    let truncated: String = norm.chars().take(4000).collect();
    format!("{endpoint}|{model}|{truncated}")
}

// --- Provider remoto (DeepSeek) ----------------------------------------------

/// Forward {model,input} a {provider}/embeddings (shape OpenAI). Devuelve
/// el JSON crudo del remoto; Err String para errores HTTP/red.
async fn remote_embed_raw(
    state: &web::Data<AppState>,
    model: &ModelEntry,
    inputs: &[String],
) -> Result<Value, String> {
    let rcfg = crate::remote::provider_of(&model.source)
        .and_then(crate::remote::config_for)
        .ok_or_else(|| format!("remote model '{}' has no API key configured", model.name))?;
    let payload = json!({"model": model.name, "input": inputs});
    let r = crate::remote::embeddings(&state.http, &rcfg, &payload).await?;
    if !r.status().is_success() {
        let status = r.status();
        let text = r.text().await.unwrap_or_default();
        return Err(format!(
            "remote {}: {}",
            status,
            &text[..text.len().min(500)]
        ));
    }
    r.json().await.map_err(|e| e.to_string())
}

// --- Fallback cross-provider para modelos remote:* ---------------------------
//
// Cuando el provider primario falla (502, timeout, red), se reintenta con un
// modelo remoto de OTRO provider con API key configurada. Sin esto, una caída
// de gemini tumbaba a todos los agentes que generan (codegen, insights, duo,
// missions). Config:
//   BYEBUT_LLM_REMOTE_FALLBACKS       default 2 intentos extra
//   BYEBUT_LLM_FALLBACK_MODELS        csv de nombres → fija la cadena

/// Modelos candidatos de fallback: un chat-remote por provider configurado
/// (diversidad real), excluyendo el que falló. Máx 4.
fn remote_fallback_models(cfg: &crate::config::Config, failed: &str) -> Vec<String> {
    let models = models::discover(cfg);
    if let Ok(csv) = std::env::var("BYEBUT_LLM_FALLBACK_MODELS") {
        return csv
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty() && *s != failed)
            .filter(|name| {
                models::resolve(&models, name)
                    .map(|m| {
                        m.kind == ModelKind::Chat
                            && crate::remote::is_remote(&m.source)
                            && crate::remote::provider_of(&m.source)
                                .and_then(crate::remote::config_for)
                                .is_some()
                    })
                    .unwrap_or(false)
            })
            .map(str::to_string)
            .collect();
    }
    let mut out = Vec::new();
    for p in crate::remote::providers() {
        if out.len() >= 4 || crate::remote::config_for(p.id).is_none() {
            continue;
        }
        if let Some(m) = models.iter().find(|m| {
            m.kind == ModelKind::Chat
                && m.name != failed
                && crate::remote::provider_of(&m.source) == Some(p.id)
        }) {
            out.push(m.name.clone());
        }
    }
    // Ordenar por salud medida (últimos 7d): brazos con ok_rate >= 10%
    // primero (mejor ok_rate arriba), brazos con pocas muestras al medio,
    // brazos claramente muertos (n>=5 y ok_rate<10%) al final.
    let health = store::model_health();
    let score = |name: &str| -> (i32, f64) {
        match health.iter().find(|h| h.0 == name) {
            Some((_, n, ok, _)) if *n >= 5 => {
                if *ok < 0.1 {
                    (2, *ok)
                } else {
                    (0, -*ok)
                }
            }
            Some((_, _, ok, _)) => (1, -*ok),
            None => (1, 0.0),
        }
    };
    out.sort_by(|a, b| score(a).partial_cmp(&score(b)).unwrap_or(std::cmp::Ordering::Equal));
    out
}

/// Un intento de chat contra un modelo del registry. Devuelve la Response
/// cruda si el provider respondió 2xx; si no, Err con detalle.
async fn remote_chat_try(
    http: &reqwest::Client,
    cfg: &crate::config::Config,
    model_name: &str,
    payload: &Value,
) -> Result<reqwest::Response, String> {
    let models = models::discover(cfg);
    let m = models::resolve(&models, model_name)
        .ok_or_else(|| format!("model '{model_name}' not in registry"))?;
    let provider_id = crate::remote::provider_of(&m.source).unwrap_or("").to_string();
    let rcfg = crate::remote::config_for(&provider_id)
        .ok_or_else(|| format!("{provider_id}: no API key configured"))?;
    let mut p = payload.clone();
    p["model"] = json!(m.name);
    let resp = crate::remote::chat_completion(http, &rcfg, &p)
        .await
        .map_err(|e| format!("{provider_id}: {e}"))?;
    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        // Algunos modelos deprecán temperature/top_p (p.ej. claude vía
        // kaggle proxy → 400 "temperature is deprecated"). Reintento una
        // vez sin esos campos antes de declarar fallo.
        if status == reqwest::StatusCode::BAD_REQUEST
            && (text.contains("temperature") || text.contains("top_p"))
        {
            let mut p2 = p.clone();
            if let Some(obj) = p2.as_object_mut() {
                obj.remove("temperature");
                obj.remove("top_p");
            }
            if let Ok(r2) = crate::remote::chat_completion(http, &rcfg, &p2).await {
                if r2.status().is_success() {
                    return Ok(r2);
                }
            }
        }
        return Err(format!(
            "{provider_id} {status}: {}",
            &text[..text.len().min(300)]
        ));
    }
    Ok(resp)
}

pub struct RemoteChatOk {
    pub resp: reqwest::Response,
    pub model: String,
}

/// Intenta el modelo pedido y luego la cadena de fallback cross-provider.
/// Err = todos los providers agotados (último error en el mensaje).
async fn remote_chat_with_fallback(
    state: &web::Data<AppState>,
    model: &ModelEntry,
    payload: &Value,
) -> Result<RemoteChatOk, String> {
    let max_fallbacks = std::env::var("BYEBUT_LLM_REMOTE_FALLBACKS")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(2);
    let candidates: Vec<String> = std::iter::once(model.name.clone())
        .chain(remote_fallback_models(&state.cfg, &model.name))
        .take(1 + max_fallbacks)
        .collect();
    let mut last_err = String::new();
    for cand in &candidates {
        match remote_chat_try(&state.http, &state.cfg, cand, payload).await {
            Ok(resp) => {
                if cand != &model.name {
                    tracing::warn!("[llm-sidecar] fallback remote: {} → {}", model.name, cand);
                }
                return Ok(RemoteChatOk {
                    resp,
                    model: cand.clone(),
                });
            }
            Err(e) => {
                tracing::warn!("[llm-sidecar] remote falló {cand}: {e}");
                last_err = format!("{cand}: {e}");
            }
        }
    }
    Err(format!(
        "remote providers agotados ({} intentos): {last_err}",
        candidates.len()
    ))
}

/// /api/generate sobre modelo remote → DeepSeek /chat/completions.
/// Traduce prompt+system a messages OpenAI y la respuesta a shape Ollama.
async fn generate_remote(
    state: web::Data<AppState>,
    auth: AuthCtx,
    model: ModelEntry,
    body: &GenerateReq,
    start: Instant,
) -> Result<HttpResponse, actix_web::Error> {
    let Some(_rcfg) = crate::remote::provider_of(&model.source).and_then(crate::remote::config_for)
    else {
        record_task(
            &auth,
            &model.name,
            "generate",
            0,
            0,
            start,
            "remote_error",
            body.task_type.as_deref(),
        );
        return Ok(HttpResponse::ServiceUnavailable().json(json!({
            "error": format!("remote model '{}' has no API key configured", model.name)
        })));
    };
    let opts = body.options.as_ref();
    let mut messages = Vec::new();
    if let Some(sys) = &body.system {
        messages.push(json!({"role": "system", "content": sys}));
    }
    messages.push(json!({"role": "user", "content": body.prompt}));
    let payload = crate::remote::openai_payload(
        &model.name,
        messages,
        body.stream.unwrap_or(false),
        opts.and_then(|o| o.num_predict)
            .map(|n| n as u64)
            .unwrap_or(512),
        opts.and_then(|o| o.temperature).unwrap_or(0.7),
        opts.and_then(|o| o.top_p).unwrap_or(0.9),
        opts.and_then(|o| o.stop.clone()),
    );
    // Cache gate: solo no-stream (streaming no se cachea en v1).
    let ck = if llm_cache_enabled() && !body.stream.unwrap_or(false) {
        let content = format!(
            "{}\n{}",
            body.system.clone().unwrap_or_default(),
            body.prompt
        );
        Some(cache_key("generate", &model.name, &content))
    } else {
        None
    };
    if let Some(key) = &ck {
        if let Some(cached) = store::cache_get(key) {
            if let Ok(v) = serde_json::from_str::<Value>(&cached) {
                record_task(
                    &auth,
                    &model.name,
                    "generate",
                    0,
                    0,
                    start,
                    "cache_hit",
                    body.task_type.as_deref(),
                );
                return Ok(HttpResponse::Ok().json(v));
            }
        }
    }
    let RemoteChatOk {
        resp,
        model: used_model,
    } = match remote_chat_with_fallback(&state, &model, &payload).await {
        Ok(ok) => ok,
        Err(e) => {
            record_task(
                &auth,
                &model.name,
                "generate",
                0,
                0,
                start,
                "remote_error",
                body.task_type.as_deref(),
            );
            return Ok(HttpResponse::BadGateway().json(json!({"error": e})));
        }
    };
    if body.stream.unwrap_or(false) {
        record(&auth, &used_model, "generate", 0, 0, start, "stream");
        return Ok(stream_sse(
            resp,
            StreamParse::Chat,
            StreamEmit::Generate,
            used_model.clone(),
        ));
    }
    let v: Value = resp.json().await.unwrap_or(json!({}));
    let content = crate::remote::extract_content(&v);
    let (pt, ct) = crate::remote::extract_usage(&v);
    record_task(
        &auth,
        &used_model,
        "generate",
        pt,
        ct,
        start,
        "ok",
        body.task_type.as_deref(),
    );
    let out = json!({
        "model": used_model,
        "created_at": now_ts(),
        "response": content,
        "done": true,
        "done_reason": "stop",
        "prompt_eval_count": pt,
        "eval_count": ct,
        "total_duration": start.elapsed().as_nanos() as i64,
    });
    if let Some(key) = &ck {
        store::cache_put(key, "generate", &used_model, &out.to_string());
    }
    Ok(HttpResponse::Ok().json(out))
}

/// /api/chat sobre modelo remote → DeepSeek /chat/completions.
async fn chat_remote(
    state: web::Data<AppState>,
    auth: AuthCtx,
    model: ModelEntry,
    body: &ChatReq,
    start: Instant,
) -> Result<HttpResponse, actix_web::Error> {
    let Some(_rcfg) = crate::remote::provider_of(&model.source).and_then(crate::remote::config_for)
    else {
        record_task(
            &auth,
            &model.name,
            "chat",
            0,
            0,
            start,
            "remote_error",
            body.task_type.as_deref(),
        );
        return Ok(HttpResponse::ServiceUnavailable().json(json!({
            "error": format!("remote model '{}' has no API key configured", model.name)
        })));
    };
    let opts = body.options.as_ref();
    let messages: Vec<Value> = body
        .messages
        .iter()
        .map(|m| json!({"role": m.role, "content": m.content}))
        .collect();
    // Cache key antes de mover `messages` al payload.
    let ck = if llm_cache_enabled() && !body.stream.unwrap_or(false) {
        let content = serde_json::to_string(&messages).unwrap_or_default();
        Some(cache_key("chat", &model.name, &content))
    } else {
        None
    };
    if let Some(key) = &ck {
        if let Some(cached) = store::cache_get(key) {
            if let Ok(v) = serde_json::from_str::<Value>(&cached) {
                record_task(
                    &auth,
                    &model.name,
                    "chat",
                    0,
                    0,
                    start,
                    "cache_hit",
                    body.task_type.as_deref(),
                );
                return Ok(HttpResponse::Ok().json(v));
            }
        }
    }
    let mut payload = crate::remote::openai_payload(
        &model.name,
        messages,
        body.stream.unwrap_or(false),
        opts.and_then(|o| o.num_predict)
            .map(|n| n as u64)
            .unwrap_or(512),
        opts.and_then(|o| o.temperature).unwrap_or(0.7),
        opts.and_then(|o| o.top_p).unwrap_or(0.9),
        opts.and_then(|o| o.stop.clone()),
    );
    if let Some(tk) = opts.and_then(|o| o.top_k) {
        payload["top_k"] = json!(tk);
    }
    let RemoteChatOk {
        resp,
        model: used_model,
    } = match remote_chat_with_fallback(&state, &model, &payload).await {
        Ok(ok) => ok,
        Err(e) => {
            record_task(
                &auth,
                &model.name,
                "chat",
                0,
                0,
                start,
                "remote_error",
                body.task_type.as_deref(),
            );
            return Ok(HttpResponse::BadGateway().json(json!({"error": e})));
        }
    };
    if body.stream.unwrap_or(false) {
        record(&auth, &used_model, "chat", 0, 0, start, "stream");
        return Ok(stream_sse(
            resp,
            StreamParse::Chat,
            StreamEmit::Chat,
            used_model.clone(),
        ));
    }
    let v: Value = resp.json().await.unwrap_or(json!({}));
    let content = crate::remote::extract_content(&v);
    let (pt, ct) = crate::remote::extract_usage(&v);
    record_task(
        &auth,
        &used_model,
        "chat",
        pt,
        ct,
        start,
        "ok",
        body.task_type.as_deref(),
    );
    let out = json!({
        "model": used_model,
        "created_at": now_ts(),
        "message": {"role": "assistant", "content": content},
        "done": true,
        "done_reason": "stop",
        "prompt_eval_count": pt,
        "eval_count": ct,
    });
    if let Some(key) = &ck {
        store::cache_put(key, "chat", &used_model, &out.to_string());
    }
    Ok(HttpResponse::Ok().json(out))
}

/// POST /v1/chat/completions sobre modelo remote:* — los providers ya
/// hablan OpenAI nativo: passthrough de payload y respuesta (stream =
/// SSE crudo). Antes de este handler el endpoint caía a pool.ensure y
/// spawneaba llama-server con gguf_path "remote://..." → 503 tras 300s.
async fn openai_chat_remote(
    state: web::Data<AppState>,
    auth: AuthCtx,
    model: ModelEntry,
    body: &OpenAiChatReq,
    start: Instant,
) -> Result<HttpResponse, actix_web::Error> {
    let Some(_rcfg) = crate::remote::provider_of(&model.source).and_then(crate::remote::config_for)
    else {
        record_task(
            &auth,
            &model.name,
            "openai_chat",
            0,
            0,
            start,
            "remote_error",
            body.task_type.as_deref(),
        );
        return Ok(HttpResponse::ServiceUnavailable().json(json!({
            "error": {"message": format!("remote model '{}' has no API key configured", model.name), "type": "server_error"}
        })));
    };
    let messages: Vec<Value> = body
        .messages
        .iter()
        .map(|m| json!({"role": m.role, "content": m.content}))
        .collect();
    let stream = body.stream.unwrap_or(false);
    let mut payload = crate::remote::openai_payload(
        &model.name,
        messages,
        stream,
        body.max_tokens
            .map(|n| n as u64)
            .or_else(|| dp_u64(&model, "num_predict"))
            .unwrap_or(512),
        body.temperature
            .or_else(|| dp_f64(&model, "temperature"))
            .unwrap_or(0.7),
        body.top_p
            .or_else(|| dp_f64(&model, "top_p"))
            .unwrap_or(0.9),
        body.stop
            .clone()
            .or_else(|| dp_stop(&model).map(|v| json!(v))),
    );
    if let Some(tk) = dp_u64(&model, "top_k") {
        payload["top_k"] = json!(tk);
    }
    let RemoteChatOk {
        resp,
        model: used_model,
    } = match remote_chat_with_fallback(&state, &model, &payload).await {
        Ok(ok) => ok,
        Err(e) => {
            record_task(
                &auth,
                &model.name,
                "openai_chat",
                0,
                0,
                start,
                "remote_error",
                body.task_type.as_deref(),
            );
            return Ok(HttpResponse::BadGateway().json(json!({
                "error": {"message": e, "type": "server_error"}
            })));
        }
    };
    if stream {
        record(&auth, &used_model, "openai_chat", 0, 0, start, "stream");
        let mut byte_stream = resp.bytes_stream();
        let s = async_stream::stream! {
            while let Some(chunk) = byte_stream.next().await {
                match chunk {
                    Ok(b) => yield Ok::<_, std::io::Error>(b),
                    Err(e) => {
                        yield Err(std::io::Error::other(e.to_string()));
                        return;
                    }
                }
            }
        };
        return Ok(actix_web::HttpResponse::Ok()
            .content_type("text/event-stream")
            .streaming(s));
    }
    let mut v: Value = resp.json().await.unwrap_or(json!({}));
    if let Some(obj) = v.as_object_mut() {
        obj.insert("model".to_string(), json!(used_model));
    }
    let (pt, ct) = crate::remote::extract_usage(&v);
    record_task(
        &auth,
        &used_model,
        "openai_chat",
        pt,
        ct,
        start,
        "ok",
        body.task_type.as_deref(),
    );
    Ok(HttpResponse::Ok().json(v))
}

fn stream_sse(
    resp: reqwest::Response,
    parse: StreamParse,
    emit: StreamEmit,
    model: String,
) -> HttpResponse {
    let byte_stream = resp.bytes_stream();
    let s = async_stream::stream! {
        let mut pending = String::new();
        let mut byte_stream = byte_stream;
        let mut finished = false;
        while let Some(chunk) = byte_stream.next().await {
            match chunk {
                Ok(bytes) => {
                    pending.push_str(&String::from_utf8_lossy(&bytes));
                    // Eventos SSE separados por línea en blanco.
                    while let Some(pos) = pending.find("\n\n") {
                        let event: String = pending.drain(..pos + 2).collect();
                        for line in event.lines() {
                            let Some(data) = line.strip_prefix("data:") else { continue };
                            let data = data.trim();
                            if data.is_empty() || data == "[DONE]" {
                                if data == "[DONE]" { finished = true; }
                                continue;
                            }
                            let Ok(v) = serde_json::from_str::<Value>(data) else { continue };
                            let content = match parse {
                                StreamParse::Completion => v.get("content").and_then(|c| c.as_str()).unwrap_or("").to_string(),
                                StreamParse::Chat => v.pointer("/choices/0/delta/content").and_then(|c| c.as_str()).unwrap_or("").to_string(),
                            };
                            let is_done = v.get("stop").and_then(|s| s.as_bool()).unwrap_or(false)
                                || v.pointer("/choices/0/finish_reason").map(|f| !f.is_null()).unwrap_or(false);
                            let line_out = match emit {
                                StreamEmit::Generate => json!({
                                    "model": model,
                                    "created_at": now_ts(),
                                    "response": content,
                                    "done": is_done,
                                }),
                                StreamEmit::Chat => json!({
                                    "model": model,
                                    "created_at": now_ts(),
                                    "message": {"role": "assistant", "content": content},
                                    "done": is_done,
                                }),
                            };
                            yield Ok::<_, std::io::Error>(actix_web::web::Bytes::from(format!("{}\n", line_out)));
                        }
                    }
                }
                Err(e) => {
                    yield Err(std::io::Error::other(e.to_string()));
                    return;
                }
            }
        }
        if !finished {
            let done_line = match emit {
                StreamEmit::Generate => json!({"model": model, "created_at": now_ts(), "response": "", "done": true, "done_reason": "stop"}),
                StreamEmit::Chat => json!({"model": model, "created_at": now_ts(), "message": {"role": "assistant", "content": ""}, "done": true, "done_reason": "stop"}),
            };
            yield Ok::<_, std::io::Error>(actix_web::web::Bytes::from(format!("{}\n", done_line)));
        }
    };
    actix_web::HttpResponse::Ok()
        .content_type("application/x-ndjson")
        .streaming(s)
}

// --- Spec Digestion -----------------------------------------------------------

/// POST /api/v1/llm/digest-spec — chunking inteligente de specs grandes.
pub async fn digest_spec(
    state: web::Data<AppState>,
    req: HttpRequest,
    body: web::Json<crate::digest::DigestRequest>,
) -> HttpResponse {
    let auth = auth_ctx(&req, &state.cfg);
    if auth.plan == "none" {
        return HttpResponse::Unauthorized().json(json!({"error": "invalid API key"}));
    }
    
    let result = crate::digest::digest_spec(&body.spec, body.max_chunk_bytes);
    
    HttpResponse::Ok().json(json!({
        "status": "success",
        "chunks": result.chunks,
        "total_chunks": result.total_chunks,
        "total_bytes": result.total_bytes,
    }))
}
