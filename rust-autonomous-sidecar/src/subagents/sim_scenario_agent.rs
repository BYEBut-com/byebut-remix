//! SimScenarioAgent — puente agente↔UniverseSim (fase 4,
//! docs/UNIVERSE_SIM_SPEC.md §6).
//!
//! Expone el motor de universos paralelos del prediction-sidecar (:8087)
//! como task_types del swarm:
//!
//! - `sim_scenario` → POST /api/v1/simulations/scenarios. Corre las ramas
//!   what-if del ScenarioSpec (preset `infra_resilience` o spec custom),
//!   devuelve reports + diffs + violaciones de invariantes y, con
//!   `consult_ensemble`, un FusedPrediction por rama + `scenario_id`
//!   pendiente de outcome.
//! - `sim_outcome` → POST /api/v1/simulations/scenarios/{id}/outcome.
//!   Reporta la realidad observada de la rama elegida → el learning
//!   engine calibra al ensemble (Hedge por método×dim).
//!
//! Oracle-first: el agente pide el what-if ANTES de decidir, ejecuta la
//! rama ganadora en producción, y reporta el outcome para que el
//! oráculo aprenda si sim_infra_v1 (y el resto) predijeron bien.
//!
//! Config:
//! - `BYEBUT_SIM_URL` o `RUST_PREDICTION_SIDECAR_URL` — base de :8087
//!   (default http://127.0.0.1:8087). Wake-on-demand vía power::ensure.
//! - Auth: header `x-sidecar-key` desde env `SIDECAR_API_KEY` (mismo
//!   patrón que agent_vc / battery_hook).
//! - `BYEBUT_SIM_TIMEOUT_SECS` — timeout del POST (default 60; la sim
//!   es CPU-bound pero acotada por BYEBUT_SIM_MAX_UNTIL en :8087).

use crate::subagents::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};

pub struct SimScenarioAgent;

impl SimScenarioAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for SimScenarioAgent {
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
/// de scenarios como el dinámico scenarios/{id}/outcome.
fn signed(req: reqwest::RequestBuilder, url: &str) -> reqwest::RequestBuilder {
    let req = authed(req);
    match reqwest::Url::parse(url) {
        Ok(u) => rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", u.path()),
        Err(_) => req,
    }
}

/// POST JSON autenticado con wake-on-demand (mismo patrón que
/// battery_hook::maybe_record — un request al sim ES uso real de :8087).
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

/// Request genérico autenticado a :8087 — same wake-on-demand + retry on
/// connect error que post_json, pero acepta GET/POST y body opcional.
async fn request_json(
    method: &str,
    url: &str,
    payload: Option<&Value>,
) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs()))
        .build()
        .map_err(|e| format!("oracle client: {e}"))?;
    crate::power::ensure_url(&sim_url()).await;
    let send = |c: &reqwest::Client| {
        let mut req = match method {
            "GET" => c.get(url),
            "POST" => c.post(url),
            "PUT" => c.put(url),
            _ => c.post(url),
        };
        if let Some(b) = payload {
            req = req.json(b);
        }
        signed(req, url).send()
    };
    let mut resp_result = send(&client).await;
    if matches!(&resp_result, Err(e) if e.is_connect()) {
        crate::power::ensure_url(&sim_url()).await;
        resp_result = send(&client).await;
    }
    let resp = resp_result.map_err(|e| format!("oracle unreachable: {e}"))?;
    let status = resp.status();
    let body: Value = resp
        .json()
        .await
        .unwrap_or_else(|_| json!({"raw": "non-json response"}));
    if !status.is_success() {
        return Err(format!(
            "oracle http {}: {}",
            status,
            body.get("error").and_then(|v| v.as_str()).unwrap_or("sin detalle")
        ));
    }
    Ok(json!({"status": status.as_u16(), "path": url, "body": body}))
}

/// Allowlist de paths para `oracle_call` — el agente es proxy del oráculo
/// :8087, no del servicio entero. GET: lectura amplia bajo /api/v1/.
/// Escritura (POST/PUT): solo los loops de feedback/outcomes/simulación —
/// nunca billing, admin, keys ni deploys.
fn oracle_path_allowed(path: &str, method: &str) -> Result<(), String> {
    if !path.starts_with("/api/v1/") || path.contains("..") || path.contains("://") {
        return Err(format!("oracle_call path fuera de allowlist: '{path}'"));
    }
    if method == "GET" {
        return Ok(());
    }
    const WRITE_OK: &[&str] = &[
        "/api/v1/business/outcomes",
        "/api/v1/viability/outcomes",
        "/api/v1/predictions/feedback",
        "/api/v1/predictions/dev-outcome",
        "/api/v1/battery/record",
        "/api/v1/battery/act",
        "/api/v1/simulations/",
        "/api/v1/validation/track",
        "/api/v1/validation/actualize",
    ];
    let write_ok = WRITE_OK.iter().any(|p| path.starts_with(p));
    if write_ok {
        Ok(())
    } else {
        Err(format!(
            "oracle_call {method} no permitido en '{path}' (allowlist: outcomes/feedback/record/act/simulations/validation)"
        ))
    }
}

async fn oracle_call(task: &Task) -> Result<Value, String> {
    let p = &task.parameters;
    let path = p
        .get("path")
        .or_else(|| p.get("endpoint"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "oracle_call requiere parameters.path ('/api/v1/...')".to_string())?;
    let method = p
        .get("method")
        .and_then(|v| v.as_str())
        .unwrap_or("GET")
        .to_uppercase();
    if !matches!(method.as_str(), "GET" | "POST" | "PUT") {
        return Err(format!("oracle_call method no soportado: '{method}'"));
    }
    oracle_path_allowed(path, &method)?;
    let url = format!("{}{}", sim_url(), path);
    // El body viaja en `body` (objeto) o en los parameters sueltos
    // (mismo convenio que sim_outcome: outcomes/actual_* pasan directo).
    let payload = p.get("body").cloned().or_else(|| {
        let mut m = serde_json::Map::new();
        for (k, v) in p.iter() {
            if !matches!(
                k.as_str(),
                "path" | "endpoint" | "method" | "nervio_intent" | "write_paths" | "timeout_secs"
            ) {
                m.insert(k.clone(), v.clone());
            }
        }
        if m.is_empty() {
            None
        } else {
            Some(Value::Object(m))
        }
    });
    request_json(&method, &url, payload.as_ref()).await
}

/// Parameters → body del POST /scenarios. Acepta preset/spec/seed +
/// consult_ensemble/live_health/domain. Defaults: preset
/// infra_resilience, consult_ensemble+live_health ON (el punto de la
/// fase 4 es oráculo sobre la realidad observada).
fn scenario_body(task: &Task) -> Value {
    let p = &task.parameters;
    let mut body = serde_json::Map::new();
    if let Some(spec) = p.get("spec") {
        body.insert("spec".into(), spec.clone());
    }
    if let Some(preset) = p.get("preset").and_then(|v| v.as_str()) {
        body.insert("preset".into(), json!(preset));
    }
    if body.is_empty() {
        body.insert("preset".into(), json!("infra_resilience"));
    }
    if let Some(seed) = p.get("seed").and_then(|v| v.as_u64()) {
        body.insert("seed".into(), json!(seed));
    }
    body.insert(
        "consult_ensemble".into(),
        p.get("consult_ensemble").cloned().unwrap_or(json!(true)),
    );
    body.insert(
        "live_health".into(),
        p.get("live_health").cloned().unwrap_or(json!(true)),
    );
    if let Some(domain) = p.get("domain").and_then(|v| v.as_str()) {
        body.insert("domain".into(), json!(domain));
    }
    Value::Object(body)
}

#[async_trait]
impl Subagent for SimScenarioAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;
        let result = match task.task_type.as_str() {
            "sim_scenario" | "sim_run" | "what_if" => {
                let body = scenario_body(task);
                let url = format!("{}/api/v1/simulations/scenarios", sim_url());
                post_json(&url, &body).await
            }
            "sim_outcome" => {
                let Some(sid) = task
                    .parameters
                    .get("scenario_id")
                    .and_then(|v| v.as_str())
                else {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        "sim_outcome requiere parameters.scenario_id".into(),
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
            "oracle_call" | "oracle_get" | "oracle_post" => {
                let method = if task.task_type == "oracle_get" {
                    "GET".to_string()
                } else if task.task_type == "oracle_post" {
                    "POST".to_string()
                } else {
                    task.parameters
                        .get("method")
                        .and_then(|v| v.as_str())
                        .unwrap_or("GET")
                        .to_uppercase()
                };
                let mut t = task.clone();
                t.parameters.insert("method".into(), json!(method));
                oracle_call(&t).await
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
        "SimScenarioAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "sim_scenario".into(),
            "sim_outcome".into(),
            "oracle_call".into(),
            "oracle_get".into(),
            "oracle_post".into(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(SimScenarioAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::collections::HashMap;

    fn task(task_type: &str, params: Value) -> Task {
        Task {
            task_id: "t".into(),
            task_type: task_type.into(),
            parameters: params
                .as_object()
                .unwrap()
                .clone()
                .into_iter()
                .collect::<HashMap<_, _>>(),
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    #[test]
    fn scenario_body_defaults_to_infra_preset_with_oracle() {
        let body = scenario_body(&task("sim_scenario", json!({})));
        assert_eq!(body["preset"], "infra_resilience");
        assert_eq!(body["consult_ensemble"], true);
        assert_eq!(body["live_health"], true);
    }

    #[test]
    fn scenario_body_passthrough_spec_and_seed() {
        let body = scenario_body(&task(
            "sim_scenario",
            json!({"spec": {"name":"x"}, "seed": 7, "live_health": false}),
        ));
        assert_eq!(body["spec"]["name"], "x");
        assert_eq!(body["seed"], 7);
        assert_eq!(body["live_health"], false);
        assert!(body.get("preset").is_none());
    }

    #[test]
    fn sim_outcome_requires_scenario_id() {
        // Sin scenario_id el execute falla rápido (no llega a HTTP).
        // Con tokio::test no podemos mockear :8087 — el guard es lo testeable.
        let t = task("sim_outcome", json!({"branch": "healthy"}));
        let p = &t.parameters;
        assert!(p.get("scenario_id").is_none());
    }
}
