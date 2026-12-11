//! BrowserAgent — subagente browser headless via Playwright (2026-12-04).
//!
//! Delega a `scripts/browser-agent.mjs` (Node + playwright, ya instalado)
//! que maneja un Chromium real: navigate, screenshot, console logs, eval
//! JS, click/type/hover. Devuelve resultado JSON + artifacts[] con el
//! path del screenshot para review UX.
//!
//! Sesión persistente (2026-12-08): por default el agente mantiene UN
//! proceso driver `--serve` con browser+página vivos entre tasks — las
//! acciones reutilizan la página (login/navigation state persisten).
//! `session:false` en parameters fuerza el modo one-shot anterior.
//! El driver se mata por idle >15min en el próximo uso o al caer el sidecar
//! (kill_on_drop).
//!
//! Parameters:
//!   url          (string) — requerido en one-shot y en la primera
//!                 navegación del modo serve; después es opcional (la
//!                 página viva se reutiliza)
//!   action       (string, default "navigate") — navigate|screenshot|
//!                 console|eval|click|type|text|hover|audit|snapshot
//!   selector     (string) — para click/type/text/hover
//!   script       (string) — JS para eval
//!   text         (string) — para type
//!   viewport     ({width,height}) — default 1280x800
//!   full_page    (bool) — screenshot página completa
//!   new_context  (bool) — serve: recrea contexto+página (login/logout)
//!   session      (bool, default true) — false = one-shot como antes
//!   timeout_ms   (u64, default 30000, clamp 120000)
//!   wait_until   (string) — load|domcontentloaded|networkidle
//!   output_dir   (string) — default .agents/data/browser-artifacts
//!
//! Devuelve { ok, action, url, title, console_logs[], result fields...,
//!            artifacts[] (screenshot), wall_ms, driver:"playwright",
//!            session:"persistent"|"one-shot" }.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout};

const MAX_TIMEOUT_MS: u64 = 120_000;
const SESSION_IDLE: Duration = Duration::from_secs(15 * 60);

/// Driver `--serve` vivo: un JSON-request por línea por stdin, una línea
/// JSON de respuesta por stdout. Mutex serializa tasks (una sola página).
struct BrowserSession {
    child: Child,
    stdin: ChildStdin,
    stdout: tokio::io::Lines<BufReader<ChildStdout>>,
    last_used: Instant,
}

static BROWSER_SESSION: tokio::sync::Mutex<Option<BrowserSession>> =
    tokio::sync::Mutex::const_new(None);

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

fn bool_param(task: &Task, key: &str, default: bool) -> bool {
    task.parameters
        .get(key)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

fn driver_script() -> PathBuf {
    workspace_root().join("scripts").join("browser-agent.mjs")
}

/// Request JSON para el driver (solo campos soportados).
fn build_request(task: &Task, timeout_ms: u64) -> String {
    let url = str_param(task, "url").unwrap_or("");
    let mut req = serde_json::Map::new();
    if !url.trim().is_empty() {
        req.insert("url".into(), json!(url));
    }
    req.insert(
        "action".into(),
        json!(str_param(task, "action").unwrap_or("navigate")),
    );
    for key in ["selector", "script", "text", "output_dir", "wait_until"] {
        if let Some(v) = task.parameters.get(key) {
            req.insert(key.to_string(), v.clone());
        }
    }
    if let Some(vp) = task.parameters.get("viewport") {
        req.insert("viewport".into(), vp.clone());
    }
    for key in ["full_page", "new_context"] {
        if let Some(v) = task.parameters.get(key) {
            req.insert(key.into(), v.clone());
        }
    }
    req.insert("timeout_ms".into(), json!(timeout_ms));
    serde_json::Value::Object(req).to_string()
}

/// Mata la sesión si el driver murió o supera el idle; devuelve slot libre.
async fn reap_session_if_stale(guard: &mut Option<BrowserSession>) {
    let stale = match guard.as_ref() {
        Some(s) => s.last_used.elapsed() > SESSION_IDLE,
        None => false,
    };
    if stale {
        if let Some(mut s) = guard.take() {
            let _ = s.child.kill().await;
        }
    }
}

/// Ejecuta un request contra el driver persistente. Err → el caller debe
/// matar la sesión y caer a one-shot.
async fn session_request(req_json: &str, timeout: Duration) -> Result<serde_json::Value, String> {
    let mut guard = BROWSER_SESSION.lock().await;
    reap_session_if_stale(&mut guard).await;

    if guard.is_none() {
        let script = driver_script();
        let mut child = crate::hidden_command::hidden_tokio_command("node")
            .arg(&script)
            .arg("--serve")
            .current_dir(workspace_root())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            // stderr a null: playwright loguea ruido; si llenara el pipe
            // el driver se bloquearía.
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| format!("spawn serve falló: {e}"))?;
        let stdin = child.stdin.take().ok_or("stdin no piped")?;
        let stdout = child.stdout.take().ok_or("stdout no piped")?;
        *guard = Some(BrowserSession {
            child,
            stdin,
            stdout: BufReader::new(stdout).lines(),
            last_used: Instant::now(),
        });
    }

    let session = guard.as_mut().expect("session recién creada");
    let write = async {
        session.stdin.write_all(req_json.as_bytes()).await?;
        session.stdin.write_all(b"\n").await?;
        session.stdin.flush().await
    };
    if let Err(e) = write.await {
        kill_session(&mut guard).await;
        return Err(format!("stdin write falló: {e}"));
    }

    let line = match tokio::time::timeout(timeout, session.stdout.next_line()).await {
        Ok(Ok(Some(line))) => line,
        Ok(Ok(None)) => {
            kill_session(&mut guard).await;
            return Err("driver cerró stdout (EOF)".to_string());
        }
        Ok(Err(e)) => {
            kill_session(&mut guard).await;
            return Err(format!("stdout read falló: {e}"));
        }
        Err(_) => {
            kill_session(&mut guard).await;
            return Err(format!("driver timeout >{timeout:?}"));
        }
    };
    session.last_used = Instant::now();
    serde_json::from_str(&line).map_err(|e| format!("driver devolvió JSON inválido: {e}"))
}

async fn kill_session(slot: &mut Option<BrowserSession>) {
    if let Some(mut s) = slot.take() {
        let _ = s.child.kill().await;
    }
}

/// Modo one-shot (compat): spawn node por request, una página, cierre.
async fn one_shot_request(req_json: &str, timeout_ms: u64) -> Result<serde_json::Value, String> {
    let script = driver_script();
    if !script.exists() {
        return Err(format!("driver no encontrado: {}", script.display()));
    }
    let output = crate::hidden_command::hidden_tokio_command("node")
        .arg(&script)
        .arg(req_json)
        .current_dir(workspace_root())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .output();

    let driver_timeout = Duration::from_millis(timeout_ms + 30_000);
    let output = tokio::time::timeout(driver_timeout, output)
        .await
        .map_err(|_| format!("driver timeout >{driver_timeout:?}"))?
        .map_err(|e| format!("spawn node falló: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    stdout
        .lines()
        .last()
        .and_then(|l| serde_json::from_str(l).ok())
        .ok_or_else(|| {
            format!(
                "driver sin JSON válido. stdout: {}… stderr: {}…",
                &stdout[..stdout.len().min(300)],
                &stderr[..stderr.len().min(300)]
            )
        })
}

#[async_trait]
impl Subagent for BrowserAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let started = std::time::Instant::now();
        let timeout_ms = num_param(task, "timeout_ms", 30_000).min(MAX_TIMEOUT_MS);
        let use_session = bool_param(task, "session", true);
        let req_json = build_request(task, timeout_ms);

        // Validación temprana de url solo aplica a one-shot (en serve el
        // driver decide: reutiliza página si no viene url).
        if !use_session && str_param(task, "url").map(str::trim).unwrap_or("").is_empty()
            && str_param(task, "action").unwrap_or("navigate") != "eval"
        {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameter 'url' requerido".to_string(),
                started.elapsed().as_millis() as u64,
            );
        }

        let driver_timeout = Duration::from_millis(timeout_ms + 30_000);
        let mut session_mode = false;
        let mut parsed = if use_session {
            match session_request(&req_json, driver_timeout).await {
                Ok(v) => {
                    session_mode = true;
                    v
                }
                Err(e) => {
                    // Sesión caída → one-shot como red de seguridad.
                    tracing::warn!("BrowserAgent session falló ({e}), fallback one-shot");
                    match one_shot_request(&req_json, timeout_ms).await {
                        Ok(v) => v,
                        Err(e2) => {
                            return SubagentResult {
                                task_id: task.task_id.clone(),
                                agent_name: self.name(),
                                success: false,
                                result: json!({ "ok": false, "error": e2 }),
                                execution_time_ms: started.elapsed().as_millis() as u64,
                                error: Some(e2),
                            }
                        }
                    }
                }
            }
        } else {
            match one_shot_request(&req_json, timeout_ms).await {
                Ok(v) => v,
                Err(e) => {
                    return SubagentResult {
                        task_id: task.task_id.clone(),
                        agent_name: self.name(),
                        success: false,
                        result: json!({ "ok": false, "error": e }),
                        execution_time_ms: started.elapsed().as_millis() as u64,
                        error: Some(e),
                    }
                }
            }
        };

        // Envolver con artifacts[] si hay screenshot.
        if let Some(obj) = parsed.as_object_mut() {
            if let Some(shot) = obj.get("screenshot_path").and_then(|v| v.as_str()) {
                let action = str_param(task, "action").unwrap_or("navigate");
                let url = str_param(task, "url").unwrap_or("");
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
            obj.insert(
                "session".into(),
                json!(if session_mode { "persistent" } else { "one-shot" }),
            );
            obj.insert("wall_ms".into(), json!(started.elapsed().as_millis() as u64));
        }

        let ok = parsed.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
        let error_msg = parsed.get("error").and_then(|v| v.as_str()).map(str::to_string);
        if ok {
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                parsed,
                started.elapsed().as_millis() as u64,
            )
        } else {
            SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: self.name(),
                success: false,
                result: parsed,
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
            "audit".into(),
            "snapshot".into(),
            "persistent_session".into(),
        ]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(BrowserAgent)
    }
}
