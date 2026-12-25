//! DuoSimAgent — puente agente↔Duo Engine simulado (UniversoSim).
//!
//! Expone el motor de simulación del Duo Engine del prediction-sidecar (:8087)
//! como task_types del swarm:
//!
//! - `duo_sim_scenario` → POST /api/v1/simulations/duo-scenarios. Corre las
//!   variantes del dúo (baseline, fast_1round, strict_verifiers, etc.),
//!   devuelve reports + diffs y, con `consult_ensemble`, un FusedPrediction
//!   por rama + `scenario_id` pendiente de outcome.
//! - `duo_sim_outcome` → POST /api/v1/simulations/scenarios/{id}/outcome.
//!   Reporta la realidad observada de la rama elegida → el learning engine
//!   calibra al ensemble.
//!
//! Oracle-first: el agente pide el what-if del dúo ANTES de decidir configuración,
//! ejecuta la rama ganadora en producción (por ejemplo, elegir configuración
//! óptima de max_rounds o número de verifiers), y reporta el outcome.
//!
//! Config:
//! - `BYEBUT_SIM_URL` o `RUST_PREDICTION_SIDECAR_URL` — base de :8087
//!   (default http://127.0.0.1:8087). Wake-on-demand vía power::ensure.
//! - Auth: header `x-sidecar-key` desde env `SIDECAR_API_KEY`.
//! - `BYEBUT_SIM_TIMEOUT_SECS` — timeout del POST (default 60).

use crate::subagents::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};

pub struct DuoSimAgent;

impl DuoSimAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for DuoSimAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn sim_url() -> String {
    std::env::var("BYEBUT_SIM_URL")
        .or_else(|_| std::env::var("RUST_PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn timeout_secs() -> u64 {
    std::env::var("BYEBUT_SIM_TIMEOUT_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(60)
}

fn authed(req: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    match std::env::var("SIDECAR_API_KEY") {
        Ok(key) if !key.trim().is_empty() => req.header("x-sidecar-key", key.trim()),
        _ => req,
    }
}

/// x-sidecar-key + firma HMAC por request. El path firmado se extrae de
/// la URL en runtime (sin query ni host) — cubre tanto el path estático
/// de duo-scenarios como el dinámico scenarios/{id}/outcome.
fn signed(req: reqwest::RequestBuilder, url: &str) -> reqwest::RequestBuilder {
    let req = authed(req);
    match reqwest::Url::parse(url) {
        Ok(u) => rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", u.path()),
        Err(_) => req,
    }
}

async fn post_json(url: &str, payload: &Value) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs()))
        .build()
        .map_err(|e| format!("sim client: {e}"))?;
    crate::power::ensure_url(&sim_url()).await;
    let mut resp_result = signed(client.post(url).json(payload), url).send().await;
    if matches!(&resp_result, Err(e) if e.is_connect()) {
        crate::power::ensure_url(&sim_url()).await;
        resp_result = signed(client.post(url).json(payload), url).send().await;
    }
    let resp = resp_result.map_err(|e| format!("sim unreachable: {e}"))?;
    let status = resp.status();
    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("sim response parse: {e}"))?;
    if !status.is_success() {
        return Err(format!(
            "sim http {}: {}",
            status,
            body.get("error").and_then(|v| v.as_str()).unwrap_or("sin detalle")
        ));
    }
    Ok(body)
}

/// Parameters → body del POST /duo-scenarios. Acepta preset/spec/seed +
/// consult_ensemble/domain. Defaults: preset duo-sim, consult_ensemble ON.
fn duo_scenario_body(task: &Task) -> Value {
    let p = &task.parameters;
    let mut body = serde_json::Map::new();
    if let Some(spec) = p.get("spec") {
        body.insert("spec".into(), spec.clone());
    }
    if let Some(preset) = p.get("preset").and_then(|v| v.as_str()) {
        body.insert("preset".into(), json!(preset));
    }
    if body.is_empty() {
        body.insert("preset".into(), json!("duo-sim"));
    }
    if let Some(seed) = p.get("seed").and_then(|v| v.as_u64()) {
        body.insert("seed".into(), json!(seed));
    }
    body.insert(
        "consult_ensemble".into(),
        p.get("consult_ensemble").cloned().unwrap_or(json!(true)),
    );
    if let Some(domain) = p.get("domain").and_then(|v| v.as_str()) {
        body.insert("domain".into(), json!(domain));
    }
    Value::Object(body)
}

#[async_trait]
impl Subagent for DuoSimAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;
        let result = match task.task_type.as_str() {
            "duo_sim_scenario" | "duo_what_if" => {
                let body = duo_scenario_body(task);
                let url = format!("{}/api/v1/simulations/duo-scenarios", sim_url());
                post_json(&url, &body).await
            }
            "duo_sim_outcome" => {
                // Reutilizamos el endpoint genérico de outcome
                let Some(sid) = task
                    .parameters
                    .get("scenario_id")
                    .and_then(|v| v.as_str())
                else {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        "duo_sim_outcome requiere parameters.scenario_id".into(),
                        elapsed(),
                    );
                };
                let p = &task.parameters;
                let mut body = serde_json::Map::new();
                if let Some(v) = p.get("branch") {
                    body.insert("branch".into(), v.clone());
                }
                for key in ["actual_impact", "actual_cost", "actual_time_hours"] {
                    if let Some(v) = p.get(key) {
                        body.insert(key.into(), v.clone());
                    }
                }
                if let Some(v) = p.get("outcomes") {
                    body.insert("outcomes".into(), v.clone());
                }
                if let Some(v) = p.get("was_successful") {
                    body.insert("was_successful".into(), v.clone());
                }
                let url = format!(
                    "{}/api/v1/simulations/scenarios/{}/outcome",
                    sim_url(),
                    sid
                );
                post_json(&url, &Value::Object(body)).await
            }
            other => Err(format!("task_type no soportado: '{other}'")),
        };
        match result {
            Ok(value) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                value,
                elapsed(),
            ),
            Err(e) => SubagentResult::failure(task.task_id.clone(), self.name(), e, elapsed()),
        }
    }

    fn name(&self) -> String {
        "DuoSimAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["duo_sim_scenario".into(), "duo_sim_outcome".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DuoSimAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn duo_scenario_body_default() {
        let task = Task {
            task_id: "test".into(),
            task_type: "duo_sim_scenario".into(),
            parameters: std::collections::HashMap::new(),
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let body = duo_scenario_body(&task);
        assert_eq!(body["preset"], "duo-sim");
        assert_eq!(body["consult_ensemble"], true);
    }

    #[test]
    fn duo_scenario_body_custom() {
        let mut params = std::collections::HashMap::new();
        params.insert("seed".to_string(), json!(42));
        params.insert("consult_ensemble".to_string(), json!(false));
        let task = Task {
            task_id: "test".into(),
            task_type: "duo_sim_scenario".into(),
            parameters: params,
            context: None,
            required_capability: None,
            agent_name: None,
        };
        let body = duo_scenario_body(&task);
        assert_eq!(body["seed"], 42);
        assert_eq!(body["consult_ensemble"], false);
    }
}
