//! CompassAgent — delegate del ByeBut Compass (motor de navegación
//! estratégica) que vive en Express (`server/services/compass/`).
//!
//! El Compass es el "sentido direccional" del swarm: barre el stack
//! completo (servicios, infra, swarms, repo, wiring audit), puntúa los
//! 4 campos (connect/community/coproduce/innovate), cruza con
//! `.harness/strategy/portfolio.json` y deriva acciones acotadas por
//! modo de autonomía (observe|recommend|propose|act).
//!
//! Este agente es un `delegates_http` puro: traduce `task.parameters`
//! a los endpoints `/api/v1/compass/*` de Express. Auth service-to-
//! service vía `x-sidecar-key` (= `SIDECAR_API_KEY`), mismo secreto que
//! los sidecars ya se pasan entre sí.
//!
//! `parameters.mode`:
//!   - "state"    (default) → GET /state — último CompassState (o sweep
//!                 si tiene >60s — puede tardar ~10s la primera vez)
//!   - "sweep"    → POST /sweep — fuerza un sweep fresco
//!   - "network"  → GET /network — snapshot crudo del data plane
//!   - "history"  → GET /history?limit=N
//!   - "actions"  → GET /actions — ledger de acciones del engine
//!   - "mode_get" → GET /mode — autonomía actual del compass
//!   - "fields"   → GET /state pero el resultado se resume a los 4
//!                 scores + heading (para consumo rápido por agentes)

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_API: &str = "http://127.0.0.1:3102";

fn api_url() -> String {
    std::env::var("BYEBUT_API_URL")
        .or_else(|_| std::env::var("API_URL"))
        .unwrap_or_else(|_| DEFAULT_API.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn sidecar_key() -> Option<String> {
    std::env::var("SIDECAR_API_KEY")
        .ok()
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())
}

pub struct CompassAgent;

#[async_trait]
impl Subagent for CompassAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("state")
            .to_string();
        let limit = task
            .parameters
            .get("limit")
            .and_then(|v| v.as_u64())
            .unwrap_or(100);

        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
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

        // Todos los endpoints compass aceptan x-sidecar-key como auth
        // service-to-service (ver server/routes/compass.ts::compassAuth)
        // y, cuando vienen, la firma HMAC x-sidecar-ts/x-sidecar-sig.
        let result = match mode.as_str() {
            "sweep" => {
                let mut r = client.post(format!("{}/api/v1/compass/sweep", api_url()));
                if let Some(k) = sidecar_key() {
                    r = r.header("x-sidecar-key", k);
                }
                rust_shared_modules::sidecar_auth::sign_reqwest(r, "POST", "/api/v1/compass/sweep")
                    .send()
                    .await
            }
            "network" => {
                let mut r = client.get(format!("{}/api/v1/compass/network", api_url()));
                if let Some(k) = sidecar_key() {
                    r = r.header("x-sidecar-key", k);
                }
                rust_shared_modules::sidecar_auth::sign_reqwest(r, "GET", "/api/v1/compass/network")
                    .send()
                    .await
            }
            "history" => {
                // El path firmado excluye el query string (?limit=N).
                let mut r = client.get(format!(
                    "{}/api/v1/compass/history?limit={}",
                    api_url(),
                    limit
                ));
                if let Some(k) = sidecar_key() {
                    r = r.header("x-sidecar-key", k);
                }
                rust_shared_modules::sidecar_auth::sign_reqwest(r, "GET", "/api/v1/compass/history")
                    .send()
                    .await
            }
            "actions" => {
                let mut r = client.get(format!("{}/api/v1/compass/actions", api_url()));
                if let Some(k) = sidecar_key() {
                    r = r.header("x-sidecar-key", k);
                }
                rust_shared_modules::sidecar_auth::sign_reqwest(r, "GET", "/api/v1/compass/actions")
                    .send()
                    .await
            }
            "mode_get" => {
                let mut r = client.get(format!("{}/api/v1/compass/mode", api_url()));
                if let Some(k) = sidecar_key() {
                    r = r.header("x-sidecar-key", k);
                }
                rust_shared_modules::sidecar_auth::sign_reqwest(r, "GET", "/api/v1/compass/mode")
                    .send()
                    .await
            }
            _ => {
                // "state" (default) y "fields" pegan al mismo endpoint —
                // el consumidor decide cuánto del CompassState usar.
                let mut r = client.get(format!("{}/api/v1/compass/state", api_url()));
                if let Some(k) = sidecar_key() {
                    r = r.header("x-sidecar-key", k);
                }
                rust_shared_modules::sidecar_auth::sign_reqwest(r, "GET", "/api/v1/compass/state")
                    .send()
                    .await
            }
        };

        match result {
            Ok(resp) => {
                let status = resp.status();
                match resp.json::<serde_json::Value>().await {
                    Ok(mut data) => {
                        data["simulated"] = json!(false);
                        data["agent"] = json!("CompassAgent");
                        data["mode"] = json!(mode);
                        data["upstream_status"] = json!(status.as_u16());
                        if !status.is_success() {
                            return SubagentResult::failure(
                                task.task_id.clone(),
                                self.name(),
                                format!("compass HTTP {}: {}", status, data),
                                start.elapsed().as_millis() as u64,
                            );
                        }
                        // next_steps: chain natural — si hay gaps críticos,
                        // sugerir el agente correcto para cerrarlos.
                        if mode == "state" || mode == "fields" {
                            if let Some(gaps) = data
                                .get("gaps")
                                .and_then(|g| g.as_array())
                            {
                                let critical = gaps
                                    .iter()
                                    .filter(|g| {
                                        g.get("severity").and_then(|s| s.as_str())
                                            == Some("critical")
                                    })
                                    .count();
                                data["next_steps"] = json!([{
                                    "action": "Cerrar los gaps críticos con el agente del área",
                                    "hint": format!("{critical} gaps críticos — wiring→WiringAuditAgent, docs→DocFreshnessAgent, servicios→power ensure vía CompassPanel"),
                                    "via": "POST /api/v1/subagents/execute"
                                }]);
                            }
                        }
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
                        format!("compass bad JSON: {e}"),
                        start.elapsed().as_millis() as u64,
                    ),
                }
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("compass request failed: {e}"),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "CompassAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "compass_state".to_string(),
            "compass_sweep".to_string(),
            "network_health".to_string(),
            "strategic_heading".to_string(),
            "swarm_compass".to_string(),
            "gap_detection".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CompassAgent)
    }
}
