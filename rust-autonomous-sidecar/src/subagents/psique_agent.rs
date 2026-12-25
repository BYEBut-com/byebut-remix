//! PsiqueAgent — Mind Model del sistema (2026-12-21).
//!
//! Figura del panteón: Psique · dominio: memoria.
//! Spec: docs/MIND_MODEL.md · catálogo externo: docs/EXTERNAL_SIGNALS_SOURCES.md
//!
//! Qué hace: la capa cognitiva de la plataforma. Delega en Express
//! (`delegates_http`) las dos superficies del Mind Model:
//!   - `/api/v1/mind-model/*`  → actor_beliefs: destila el event stream
//!     (prompts del operador vía UserPromptSubmit + razonamiento del
//!     agente vía Stop→last_assistant_message) en creencias por actor.
//!   - `/api/v1/env-signals/*` → env_beliefs: harvest de las 109 fuentes
//!     externas registradas (snapshots hasheados → extracción LLM).
//!
//! Routing por task_type/parameters:
//!   - contiene "env"/"external"/"signal"/"harvest" → POST env-signals/run
//!   - contiene "beliefs"/"query"/"status"/"list"   → GET  mind-model/beliefs|status
//!   - resto (mind_model, belief_distill, actor_beliefs, psique_scan)
//!                                                  → POST mind-model/run
//!
//! Fail-open: Express/LLM caído devuelve error honesto — nunca inventa
//! creencias (misma regla que envSignals/mindModel services).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_API: &str = "http://127.0.0.1:3102";

pub struct PsiqueAgent;

impl PsiqueAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for PsiqueAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn api_url() -> String {
    std::env::var("BYEBUT_API_URL")
        .or_else(|_| std::env::var("API_URL"))
        .unwrap_or_else(|_| DEFAULT_API.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn sidecar_headers() -> Vec<(&'static str, String)> {
    let mut h = Vec::new();
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.trim().is_empty() {
            h.push(("x-sidecar-key", key));
        }
    }
    h
}

fn param_str(task: &Task, key: &str) -> Option<String> {
    task.parameters
        .get(key)
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .or_else(|| task.parameters.get(key).and_then(|v| v.as_i64()).map(|n| n.to_string()))
        .or_else(|| task.parameters.get(key).and_then(|v| v.as_bool()).map(|b| b.to_string()))
}

/// Clasifica el task a la superficie correcta del Mind Model.
fn route(task: &Task) -> &'static str {
    let hay = format!(
        "{} {}",
        task.task_type.to_lowercase(),
        task.parameters
            .keys()
            .map(|k| k.to_lowercase())
            .collect::<Vec<_>>()
            .join(" ")
    );
    if ["env", "external", "signal", "harvest", "source"].iter().any(|k| hay.contains(k)) {
        "env"
    } else if ["beliefs", "query", "status", "list", "read"].iter().any(|k| hay.contains(k)) {
        "query"
    } else {
        "mind"
    }
}

#[async_trait]
impl Subagent for PsiqueAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mode = route(task);

        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(180))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("HTTP client: {e}"),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let result = match mode {
            // ── env-signals: harvest de fuentes externas ──────────────
            "env" => {
                let mut body = json!({});
                if let Some(v) = param_str(task, "limit") {
                    if let Ok(n) = v.parse::<u32>() {
                        body["limit"] = json!(n.min(50));
                    }
                }
                if let Some(v) = param_str(task, "extract") {
                    body["extract"] = json!(v == "true" || v == "1");
                }
                if task.parameters.get("sourceIds").and_then(|v| v.as_array()).is_some() {
                    body["sourceIds"] = task.parameters.get("sourceIds").cloned().unwrap();
                }
                let url = format!("{}/api/v1/env-signals/run", api_url());
                let mut req = client.post(&url).json(&body);
                for (k, v) in sidecar_headers() {
                    req = req.header(k, v);
                }
                send(
                    rust_shared_modules::sidecar_auth::sign_reqwest(
                        req,
                        "POST",
                        "/api/v1/env-signals/run",
                    ),
                    &url,
                )
                .await
            }
            // ── beliefs/status: lectura del Mind Model ────────────────
            "query" => {
                let status = task
                    .parameters
                    .get("status")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false)
                    || task.task_type.contains("status");
                let base = if status {
                    format!("{}/api/v1/mind-model/status", api_url())
                } else {
                    let mut q = vec![];
                    if let Some(t) = param_str(task, "actor_type").or_else(|| param_str(task, "actorType")) {
                        q.push(format!("actor_type={}", urlencoding_simple(&t)));
                    }
                    if let Some(k) = param_str(task, "actor_key").or_else(|| param_str(task, "actorKey")) {
                        q.push(format!("actor_key={}", urlencoding_simple(&k)));
                    }
                    if let Some(l) = param_str(task, "limit") {
                        q.push(format!("limit={}", urlencoding_simple(&l)));
                    }
                    format!(
                        "{}/api/v1/mind-model/beliefs{}",
                        api_url(),
                        if q.is_empty() { String::new() } else { format!("?{}", q.join("&")) }
                    )
                };
                // Path firmado sin query string (?actor_type=...&limit=...).
                let path = if status {
                    "/api/v1/mind-model/status"
                } else {
                    "/api/v1/mind-model/beliefs"
                };
                let mut req = client.get(&base);
                for (k, v) in sidecar_headers() {
                    req = req.header(k, v);
                }
                send(
                    rust_shared_modules::sidecar_auth::sign_reqwest(req, "GET", path),
                    &base,
                )
                .await
            }
            // ── mind-model: destilación event stream → actor_beliefs ──
            _ => {
                let mut body = json!({});
                if let Some(v) = param_str(task, "days") {
                    if let Ok(n) = v.parse::<u32>() {
                        body["days"] = json!(n.min(7));
                    }
                }
                if let Some(v) = param_str(task, "maxSessions") {
                    if let Ok(n) = v.parse::<u32>() {
                        body["maxSessions"] = json!(n.min(40));
                    }
                }
                if let Some(v) = param_str(task, "agentKey") {
                    body["agentKey"] = json!(v);
                }
                if let Some(arr) = task.parameters.get("actors").and_then(|v| v.as_array()) {
                    body["actors"] = json!(arr);
                }
                let url = format!("{}/api/v1/mind-model/run", api_url());
                let mut req = client.post(&url).json(&body);
                for (k, v) in sidecar_headers() {
                    req = req.header(k, v);
                }
                send(
                    rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", "/api/v1/mind-model/run"),
                    &url,
                )
                .await
            }
        };

        match result {
            Ok(json_val) => SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: self.name(),
                success: true,
                result: json!({
                    "agent": self.name(),
                    "figure": "Psique",
                    "domain": "memoria",
                    "mode": mode,
                    "response": json_val,
                }),
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: None,
            },
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                e,
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "PsiqueAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "mind_model_scan".into(),
            "belief_distill".into(),
            "actor_beliefs_refresh".into(),
            "env_signal_harvest".into(),
            "beliefs_query".into(),
            "trust_context".into(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PsiqueAgent::new())
    }
}

async fn send(req: reqwest::RequestBuilder, url: &str) -> Result<serde_json::Value, String> {
    let resp = req
        .send()
        .await
        .map_err(|e| format!("mind-model request failed: {e}"))?;
    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("mind-model read body: {e}"))?;
    if !status.is_success() {
        return Err(format!("mind-model HTTP {status} from {url}: {}", &text[..text.len().min(300)]));
    }
    serde_json::from_str(&text).map_err(|e| format!("mind-model JSON parse: {e}"))
}

fn urlencoding_simple(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            'A'..='Z' | 'a'..='z' | '0'..='9' | '-' | '_' | '.' | '~' => c.to_string(),
            _ => format!("%{:02X}", c as u32),
        })
        .collect()
}
