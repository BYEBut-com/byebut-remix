//! BrowserAgent — subagente browser headless via Playwright (2026-12-04).
//!
//! Delega a `scripts/browser-agent.mjs` (Node + playwright, ya instalado)
//! que maneja un Chromium real: navigate, screenshot, console logs, eval
//! JS, click/type/hover. Devuelve resultado JSON + artifacts[] con el
//! path del screenshot para review UX.
//!
//! Parameters:
//!   url          (string, requerido salvo action=eval sobre page previa —
//!                 en la práctica siempre requerido: cada ejecución abre
//!                 una página nueva)
//!   action       (string, default "navigate") — navigate|screenshot|
//!                 console|eval|click|type|text|hover
//!   selector     (string) — para click/type/text/hover
//!   script       (string) — JS para eval
//!   text         (string) — para type
//!   viewport     ({width,height}) — default 1280x800
//!   full_page    (bool) — screenshot página completa
//!   timeout_ms   (u64, default 30000, clamp 120000)
//!   wait_until   (string) — load|domcontentloaded|networkidle
//!   output_dir   (string) — default .agents/data/browser-artifacts
//!
//! Devuelve { ok, action, url, title, console_logs[], result fields...,
//!            artifacts[] (screenshot), wall_ms, driver:"playwright" }.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;
use tokio::process::Command;

const MAX_TIMEOUT_MS: u64 = 120_000;

pub struct BrowserAgent;

fn workspace_root() -> PathBuf {
    let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    manifest.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| manifest.to_path_buf())
}

fn str_param<'a>(task: &'a Task, key: &str) -> Option<&'a str> {
    task.parameters.get(key).and_then(|v| v.as_str())
}

fn num_param(task: &Task, key: &str, default: u64) -> u64 {
    task.parameters.get(key).and_then(|v| v.as_u64()).unwrap_or(default)
}

#[async_trait]
impl Subagent for BrowserAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let started = std::time::Instant::now();
        let url = match str_param(task, "url") {
            Some(u) if !u.trim().is_empty() => u.to_string(),
            _ => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    "parameter 'url' requerido".to_string(),
                    started.elapsed().as_millis() as u64,
                )
            }
        };
        let action = str_param(task, "action").unwrap_or("navigate").to_string();
        let timeout_ms = num_param(task, "timeout_ms", 30_000).min(MAX_TIMEOUT_MS);

        // Construir request para el driver Node (solo campos soportados).
        let mut req = serde_json::Map::new();
        req.insert("url".into(), json!(url));
        req.insert("action".into(), json!(action));
        for key in ["selector", "script", "text", "output_dir", "wait_until"] {
            if let Some(v) = task.parameters.get(key) {
                req.insert(key.to_string(), v.clone());
            }
        }
        if let Some(vp) = task.parameters.get("viewport") {
            req.insert("viewport".into(), vp.clone());
        }
        if let Some(fp) = task.parameters.get("full_page") {
            req.insert("full_page".into(), fp.clone());
        }
        req.insert("timeout_ms".into(), json!(timeout_ms));
        let req_json = serde_json::Value::Object(req).to_string();

        let script = workspace_root().join("scripts").join("browser-agent.mjs");
        if !script.exists() {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("driver no encontrado: {}", script.display()),
                started.elapsed().as_millis() as u64,
            );
        }

        let output = Command::new("node")
            .arg(&script)
            .arg(&req_json)
            .current_dir(workspace_root())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .output();

        let driver_timeout = Duration::from_millis(timeout_ms + 30_000);
        let output = match tokio::time::timeout(driver_timeout, output).await {
            Ok(Ok(o)) => o,
            Ok(Err(e)) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("spawn node falló: {e}"),
                    started.elapsed().as_millis() as u64,
                )
            }
            Err(_) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("driver timeout >{driver_timeout:?}"),
                    started.elapsed().as_millis() as u64,
                )
            }
        };

        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        let parsed: serde_json::Value = stdout
            .lines()
            .last()
            .and_then(|l| serde_json::from_str(l).ok())
            .unwrap_or_else(|| json!({ "ok": false, "error": format!("driver sin JSON válido. stdout: {}… stderr: {}…", &stdout[..stdout.len().min(300)], &stderr[..stderr.len().min(300)]) }));

        // Envolver con artifacts[] si hay screenshot.
        let mut result = parsed.clone();
        if let Some(obj) = result.as_object_mut() {
            if let Some(shot) = obj.get("screenshot_path").and_then(|v| v.as_str()) {
                obj.insert(
                    "artifacts".into(),
                    json!([{
                        "kind": "screenshot",
                        "name": shot.rsplit(['/', '\\']).next().unwrap_or("screenshot.png"),
                        "path": shot,
                        "mime": "image/png",
                        "summary": format!("screenshot {} — {}", action, url),
                    }]),
                );
            }
            obj.insert("driver".into(), json!("playwright"));
            obj.insert("wall_ms".into(), json!(started.elapsed().as_millis() as u64));
        }

        let ok = result.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
        let error_msg = result.get("error").and_then(|v| v.as_str()).map(str::to_string);
        if ok {
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                result,
                started.elapsed().as_millis() as u64,
            )
        } else {
            SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: self.name(),
                success: false,
                result,
                execution_time_ms: started.elapsed().as_millis() as u64,
                error: error_msg,
            }
        }
    }

    fn name(&self) -> String {
        "BrowserAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "navigate".into(),
            "screenshot".into(),
            "console".into(),
            "eval".into(),
            "click".into(),
            "type".into(),
            "text".into(),
            "hover".into(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(BrowserAgent)
    }
}
