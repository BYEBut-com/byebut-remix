//! FusionDelegateAgent — puente del SubagentOrchestrator (:8084) con
//! ByeBut Fusion (:8092, rust-llm-sidecar).
//!
//! ByeBut Fusion corre sesiones multi-modelo: un agente `main`
//! (default qwen2.5-coder:7b) que planifica y revisa, y un `sidekick`
//! barato (default qwen2.5:1.5b-instruct) que ejecuta subtareas
//! mecánicas delegadas — cada rol con su propio historial de mensajes.
//!
//! Modos (`parameters.mode`):
//! - `"turn"` (default): crea sesión fusion con `prompt`/`task` y corre
//!   un turno completo del loop main↔sidekick. Devuelve `session_id`
//!   para continuar la conversación en llamadas siguientes
//!   (`parameters.session_id` + `parameters.input`).
//! - `"delegate"`: delegación directa al sidekick sin loop del main
//!   (más rápido/barato para subtareas mecánicas puras).
//! - `"session"`: solo crea la sesión y devuelve los modelos asignados.
//!
//! Config: `BYEBUT_FUSION_URL` (default http://127.0.0.1:8092),
//! `BYEBUT_LLM_API_KEY` (Bearer si :8092 tiene auth habilitada),
//! overrides `BYEBUT_FUSION_MAIN_MODEL` / `BYEBUT_FUSION_SIDEKICK_MODEL`
//! ya los aplica el sidecar — acá solo passthrough opcional vía
//! `parameters.main_model` / `parameters.sidekick_model`.
//!
//! Fallback honesto: si :8092 está caído devuelve error explícito —
//! nunca fabrica una respuesta.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_FUSION_URL: &str = "http://127.0.0.1:8092";

fn fusion_url() -> String {
    std::env::var("BYEBUT_FUSION_URL")
        .unwrap_or_else(|_| DEFAULT_FUSION_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn timeout_secs(task: &Task) -> u64 {
    task.parameters
        .get("timeout_secs")
        .and_then(|v| v.as_u64())
        .unwrap_or(600) // LLM local en CPU puede tardar minutos por turno
}

fn str_param<'a>(task: &'a Task, keys: &[&str]) -> Option<&'a str> {
    keys.iter().find_map(|k| {
        task.parameters
            .get(*k)
            .and_then(|v| v.as_str())
            .or_else(|| {
                task.context
                    .as_ref()
                    .and_then(|c| c.get(*k))
                    .and_then(|v| v.as_str())
            })
    })
}

fn client(timeout: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout))
        .build()
        .map_err(|e| format!("HTTP client: {e}"))
}

fn authed(client: reqwest::Client, url: &str) -> reqwest::RequestBuilder {
    let mut req = client.post(url);
    if let Ok(key) = std::env::var("BYEBUT_LLM_API_KEY") {
        if !key.trim().is_empty() {
            req = req.bearer_auth(key.trim());
        }
    }
    req
}

async fn post_json(
    task: &Task,
    path: &str,
    payload: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let client = client(timeout_secs(task))?;
    let url = format!("{}{}", fusion_url(), path);
    crate::power::ensure_url(&fusion_url()).await;
    let resp = authed(client, &url)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("fusion request to {} failed: {}", url, e))?;
    let status = resp.status();
    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("fusion bad JSON from {}: {}", url, e))?;
    if !status.is_success() {
        return Err(format!(
            "fusion {} HTTP {}: {}",
            path,
            status,
            body.get("error").and_then(|e| e.as_str()).unwrap_or("unknown")
        ));
    }
    Ok(body)
}

pub struct FusionDelegateAgent;

#[async_trait]
impl Subagent for FusionDelegateAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mode = str_param(task, &["mode"]).unwrap_or("turn");
        let prompt = str_param(task, &["prompt", "task", "instruction", "query"])
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("{} {}", task.task_type, task.task_id));

        let result = match mode {
            // Solo crear la sesión — el caller sigue con /turn.
            "session" => {
                let mut payload = json!({ "task": prompt });
                if let Some(m) = str_param(task, &["main_model"]) {
                    payload["main_model"] = json!(m);
                }
                if let Some(m) = str_param(task, &["sidekick_model"]) {
                    payload["sidekick_model"] = json!(m);
                }
                post_json(task, "/api/v1/fusion/session", payload).await
            }
            // Delegación directa al sidekick (sin loop del main).
            "delegate" => {
                let session_id = match str_param(task, &["session_id"]) {
                    Some(id) => id.to_string(),
                    None => match post_json(
                        task,
                        "/api/v1/fusion/session",
                        json!({ "task": prompt }),
                    )
                    .await
                    {
                        Ok(s) => s
                            .get("session_id")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string(),
                        Err(e) => {
                            return SubagentResult::failure(
                                task.task_id.clone(),
                                self.name(),
                                format!("fusion session create failed: {}", e),
                                start.elapsed().as_millis() as u64,
                            );
                        }
                    },
                };
                post_json(
                    task,
                    &format!("/api/v1/fusion/session/{}/delegate", session_id),
                    json!({ "task": prompt }),
                )
                .await
                .map(|mut v| {
                    v["session_id"] = json!(session_id);
                    v
                })
            }
            // Default: turno completo main↔sidekick.
            _ => {
                // Si hay session_id, seguimos la sesión con input.
                if let Some(session_id) = str_param(task, &["session_id"]) {
                    let mut payload = json!({ "input": prompt });
                    if let Some(mt) = task.parameters.get("max_tokens").and_then(|v| v.as_u64()) {
                        payload["max_tokens"] = json!(mt);
                    }
                    post_json(
                        task,
                        &format!("/api/v1/fusion/session/{}/turn", session_id),
                        payload,
                    )
                    .await
                    .map(|mut v| {
                        v["session_id"] = json!(session_id);
                        v
                    })
                } else {
                    let mut payload = json!({ "task": prompt });
                    if let Some(m) = str_param(task, &["main_model"]) {
                        payload["main_model"] = json!(m);
                    }
                    if let Some(m) = str_param(task, &["sidekick_model"]) {
                        payload["sidekick_model"] = json!(m);
                    }
                    let created = post_json(task, "/api/v1/fusion/session", payload).await;
                    match created {
                        Ok(s) => {
                            let session_id = s
                                .get("session_id")
                                .and_then(|v| v.as_str())
                                .unwrap_or("")
                                .to_string();
                            if session_id.is_empty() {
                                return SubagentResult::failure(
                                    task.task_id.clone(),
                                    self.name(),
                                    "fusion session create returned no session_id".to_string(),
                                    start.elapsed().as_millis() as u64,
                                );
                            }
                            post_json(
                                task,
                                &format!("/api/v1/fusion/session/{}/turn", session_id),
                                json!({}),
                            )
                            .await
                            .map(|mut v| {
                                v["session_id"] = json!(session_id);
                                v["created"] = s;
                                v
                            })
                        }
                        Err(e) => Err(e),
                    }
                }
            }
        };

        match result {
            Ok(mut data) => {
                data["simulated"] = json!(false);
                data["agent"] = json!("FusionDelegateAgent");
                data["fusion_url"] = json!(fusion_url());
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    data,
                    start.elapsed().as_millis() as u64,
                )
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Fusion delegation failed: {}", e),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "FusionDelegateAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "multi_model_fusion".to_string(),
            "main_sidekick_delegation".to_string(),
            "dynamic_model_switch".to_string(),
            "local_llm_orchestration".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(FusionDelegateAgent)
    }
}
