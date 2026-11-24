//! CasinoGameAgent — creador/jugador de juegos de casino play-money.
//!
//! Delega en `rust-game-dev-sidecar:8090` `/api/v1/game-dev/casino/*`
//! (mismo patrón que WebSearchAgent → :8087). El motor de juegos es Rust
//! determinista con RNG provably-fair (commit-reveal blake3) — este agente
//! solo traduce tasks HTTP, nunca decide resultados.
//!
//! `parameters.action`:
//!   "generate" (default si hay `prompt`) → POST /games/generate
//!   "list"                              → GET /games
//!   "get"    (params.game_id)           → GET /games/{id}?reveal=
//!   "play"   (params.game_id + bet...)  → POST /games/{id}/play
//!   "verify" (params.game_id + nonce..) → POST /games/{id}/verify
//!
//! Play-money/B2B únicamente: no procesa dinero real ni canje.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_SIDECAR: &str = "http://127.0.0.1:8090";

fn sidecar_url() -> String {
    std::env::var("GAME_DEV_SIDECAR_URL")
        .or_else(|_| std::env::var("RUST_GAME_DEV_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_SIDECAR.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn param_str<'a>(task: &'a Task, key: &str) -> Option<&'a str> {
    task.parameters.get(key).and_then(|v| v.as_str())
}

fn param_u64(task: &Task, key: &str) -> Option<u64> {
    task.parameters.get(key).and_then(|v| v.as_u64())
}

fn build_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| format!("HTTP client: {e}"))
}

fn with_key(req: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
        req.header("X-Sidecar-Key", key)
    } else {
        req
    }
}

fn infer_action(task: &Task) -> String {
    if let Some(a) = param_str(task, "action") {
        return a.to_string();
    }
    if param_str(task, "prompt").is_some() || param_str(task, "game_prompt").is_some() {
        "generate".to_string()
    } else if param_str(task, "game_id").is_some() {
        "play".to_string()
    } else {
        "list".to_string()
    }
}

pub struct CasinoGameAgent;

#[async_trait]
impl Subagent for CasinoGameAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let action = infer_action(task);
        let timeout = param_u64(task, "timeout_secs").unwrap_or(60);
        let base = format!("{}/api/v1/game-dev/casino", sidecar_url());
        crate::power::ensure_url(&base).await;

        let result = async {
            let client = build_client(timeout)?;
            match action.as_str() {
                "generate" => {
                    let prompt = param_str(task, "prompt")
                        .or_else(|| param_str(task, "game_prompt"))
                        .ok_or("generate requires parameters.prompt")?;
                    let mut body = json!({ "prompt": prompt });
                    if let Some(gt) = param_str(task, "game_type") {
                        body["game_type"] = json!(gt);
                    }
                    if let Some(w) = task.parameters.get("with_assets").and_then(|v| v.as_bool()) {
                        body["with_assets"] = json!(w);
                    }
                    let resp = with_key(client.post(format!("{base}/games/generate")))
                        .json(&body)
                        .send()
                        .await
                        .map_err(|e| format!("generate request failed: {e}"))?;
                    if !resp.status().is_success() {
                        return Err(format!("generate HTTP {}", resp.status()));
                    }
                    resp.json::<serde_json::Value>()
                        .await
                        .map_err(|e| format!("generate bad JSON: {e}"))
                }
                "list" => {
                    let resp = with_key(client.get(format!("{base}/games")))
                        .send()
                        .await
                        .map_err(|e| format!("list request failed: {e}"))?;
                    if !resp.status().is_success() {
                        return Err(format!("list HTTP {}", resp.status()));
                    }
                    resp.json::<serde_json::Value>()
                        .await
                        .map_err(|e| format!("list bad JSON: {e}"))
                }
                "get" => {
                    let game_id = param_str(task, "game_id")
                        .ok_or("get requires parameters.game_id")?;
                    let reveal = task
                        .parameters
                        .get("reveal")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    let url = format!("{base}/games/{game_id}");
                    let req = client.get(&url);
                    let resp = with_key(if reveal { req.query(&[("reveal", "true")]) } else { req })
                        .send()
                        .await
                        .map_err(|e| format!("get request failed: {e}"))?;
                    if !resp.status().is_success() {
                        return Err(format!("get HTTP {}", resp.status()));
                    }
                    resp.json::<serde_json::Value>()
                        .await
                        .map_err(|e| format!("get bad JSON: {e}"))
                }
                "play" => {
                    let game_id = param_str(task, "game_id")
                        .ok_or("play requires parameters.game_id")?;
                    let bet = param_u64(task, "bet").unwrap_or(0);
                    let mut body = json!({ "bet": bet });
                    for key in ["client_seed", "nonce", "cashout", "pick", "baccarat_bets"] {
                        if let Some(v) = task.parameters.get(key) {
                            body[key] = v.clone();
                        }
                    }
                    // Roulette: bets array tal cual venga en parameters.bets.
                    if let Some(bets) = task.parameters.get("bets") {
                        body["bets"] = bets.clone();
                    }
                    let resp = with_key(client.post(format!("{base}/games/{game_id}/play")))
                        .json(&body)
                        .send()
                        .await
                        .map_err(|e| format!("play request failed: {e}"))?;
                    if !resp.status().is_success() {
                        return Err(format!("play HTTP {}", resp.status()));
                    }
                    resp.json::<serde_json::Value>()
                        .await
                        .map_err(|e| format!("play bad JSON: {e}"))
                }
                "verify" => {
                    let game_id = param_str(task, "game_id")
                        .ok_or("verify requires parameters.game_id")?;
                    let nonce = param_u64(task, "nonce").unwrap_or(0);
                    let mut body = json!({
                        "nonce": nonce,
                        "bet": param_u64(task, "bet").unwrap_or(0),
                    });
                    for key in ["client_seed", "cashout", "bets", "pick", "baccarat_bets"] {
                        if let Some(v) = task.parameters.get(key) {
                            body[key] = v.clone();
                        }
                    }
                    let resp = with_key(client.post(format!("{base}/games/{game_id}/verify")))
                        .json(&body)
                        .send()
                        .await
                        .map_err(|e| format!("verify request failed: {e}"))?;
                    if !resp.status().is_success() {
                        return Err(format!("verify HTTP {}", resp.status()));
                    }
                    resp.json::<serde_json::Value>()
                        .await
                        .map_err(|e| format!("verify bad JSON: {e}"))
                }
                other => Err(format!("unknown action '{other}' — use generate|list|get|play|verify")),
            }
        }
        .await;

        match result {
            Ok(mut data) => {
                data["simulated"] = json!(false);
                data["agent"] = json!("CasinoGameAgent");
                data["action"] = json!(action);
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
                format!("Casino game '{action}' failed: {e}"),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "CasinoGameAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "casino_game_generate".to_string(),
            "casino_game_play".to_string(),
            "casino_game_verify".to_string(),
            "provably_fair_rng".to_string(),
            "slots".to_string(),
            "roulette".to_string(),
            "crash".to_string(),
            "dice".to_string(),
            "baccarat".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CasinoGameAgent)
    }
}
