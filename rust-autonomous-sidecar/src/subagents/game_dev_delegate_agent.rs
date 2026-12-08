//! Delegadores deterministas hacia rust-game-dev-sidecar (:8090).
//! AssetGeneratorAgent genera assets; PluginBuilderAgent devuelve el
//! manifiesto y exporta el paquete de integración para Unity/Godot.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;

const DEFAULT_GAME_DEV_URL: &str = "http://127.0.0.1:8090";

fn game_dev_url() -> String {
    std::env::var("GAME_DEV_SIDECAR_URL")
        .or_else(|_| std::env::var("RUST_GAME_DEV_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_GAME_DEV_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .build()
        .map_err(|error| format!("HTTP client: {error}"))
}

fn with_key(req: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
    if let Some(key) = std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|value| !value.trim().is_empty())
    {
        req.header("X-Sidecar-Key", key)
    } else {
        req
    }
}

pub struct AssetGeneratorAgent;

#[async_trait]
impl Subagent for AssetGeneratorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let prompt = task
            .parameters
            .get("prompt")
            .or_else(|| task.parameters.get("instruction"))
            .and_then(|value| value.as_str())
            .map(str::to_string);
        let Some(prompt) = prompt else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "AssetGeneratorAgent requiere parameters.prompt".to_string(),
                start.elapsed().as_millis() as u64,
            );
        };
        let timeout = task
            .parameters
            .get("timeout_secs")
            .and_then(|value| value.as_u64())
            .unwrap_or(120)
            .clamp(10, 600);
        let base = game_dev_url();
        crate::power::ensure_url(&base).await;
        let mut body = json!({
            "prompt": prompt,
            "engine": task.parameters.get("engine").and_then(|v| v.as_str()).unwrap_or("standard"),
            "format": task.parameters.get("format").and_then(|v| v.as_str()).unwrap_or("square"),
            "quality": task.parameters.get("quality").and_then(|v| v.as_str()).unwrap_or("standard"),
            "output_type": task.parameters.get("output_type").and_then(|v| v.as_str()).unwrap_or("image"),
        });
        if let Some(genre) = task.parameters.get("genre") {
            body["genre"] = genre.clone();
        }

        let result = async {
            let client = client(timeout)?;
            let response = with_key(client.post(format!("{base}/api/v1/assets/generate")))
                .json(&body)
                .send()
                .await
                .map_err(|error| format!("asset request failed: {error}"))?;
            let status = response.status();
            let value: serde_json::Value = response
                .json()
                .await
                .map_err(|error| format!("asset bad JSON: {error}"))?;
            if !status.is_success() {
                return Err(format!(
                    "asset HTTP {}: {}",
                    status,
                    value.get("error").and_then(|error| error.as_str()).unwrap_or("unknown")
                ));
            }
            Ok(value)
        }
        .await;

        match result {
            Ok(value) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                value,
                start.elapsed().as_millis() as u64,
            ),
            Err(error) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                error,
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "AssetGeneratorAgent".to_string()
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(AssetGeneratorAgent)
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "game_asset_generation".to_string(),
            "sprite".to_string(),
            "tileset".to_string(),
            "particle".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }
}

pub struct PluginBuilderAgent;

#[async_trait]
impl Subagent for PluginBuilderAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let engine = task
            .parameters
            .get("engine")
            .and_then(|value| value.as_str())
            .unwrap_or("unity")
            .to_ascii_lowercase();
        if !matches!(engine.as_str(), "unity" | "godot") {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "PluginBuilderAgent solo admite engine=unity|godot".to_string(),
                start.elapsed().as_millis() as u64,
            );
        }
        let prompt = task
            .parameters
            .get("prompt")
            .or_else(|| task.parameters.get("instruction"))
            .and_then(|value| value.as_str())
            .unwrap_or("game integration plugin");
        let base = game_dev_url();
        crate::power::ensure_url(&base).await;
        let timeout = task
            .parameters
            .get("timeout_secs")
            .and_then(|value| value.as_u64())
            .unwrap_or(120)
            .clamp(10, 600);
        let path = if engine == "unity" {
            "/api/v1/unity/generate"
        } else {
            "/api/v1/godot/generate"
        };
        let body = json!({
            "prompt": prompt,
            "output_type": "image",
            "format": "square",
            "quality": "standard",
        });
        let result = async {
            let client = client(timeout)?;
            let response = with_key(client.post(format!("{base}{path}")))
                .json(&body)
                .send()
                .await
                .map_err(|error| format!("plugin request failed: {error}"))?;
            let status = response.status();
            let asset: serde_json::Value = response
                .json()
                .await
                .map_err(|error| format!("plugin bad JSON: {error}"))?;
            if !status.is_success() {
                return Err(format!("plugin HTTP {status}: {asset}"));
            }
            Ok(json!({
                "engine": engine,
                "asset": asset,
                "manifest": {
                    "name": task.parameters.get("plugin_name").and_then(|v| v.as_str()).unwrap_or("byebut-game-plugin"),
                    "engine": engine,
                    "export": "package",
                    "source": "rust-game-dev-sidecar"
                }
            }))
        }
        .await;

        match result {
            Ok(value) => SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                value,
                start.elapsed().as_millis() as u64,
            ),
            Err(error) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                error,
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "PluginBuilderAgent".to_string()
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PluginBuilderAgent)
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "unity_plugin".to_string(),
            "godot_plugin".to_string(),
            "plugin_manifest".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }
}
