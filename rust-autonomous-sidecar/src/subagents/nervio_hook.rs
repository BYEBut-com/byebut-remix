//! Nervio hook — telemetría del enjambre al sistema nervioso central.
//!
//! Cada ejecución del `SubagentOrchestrator` emite eventos al crate
//! `nervio` vía `POST :8080/api/swarm/nervio/event` (rust-sidecar →
//! NervioBridge → System::append_event → médula determinista).
//!
//! Dos señales por task:
//! - `maybe_intent` (pre-ejecución): paths de escritura
//!   (`write_paths`/`files`/`targets`/`allowed_files`, o `paths` en
//!   agentes que escriben) → `write_intent`. Lecturas (`read_paths`,
//!   `paths` en agentes read-only o `nervio_intent:"read"`) →
//!   `custom:agent:read_intent` (observabilidad sin ownership falso).
//!   `nervio_intent:"none"` saltea el intent. Con `BYEBUT_NERVIO_GATE=on`
//!   el reject de la médula BLOQUEA la ejecución (gate real); si no,
//!   es advisory.
//! - `maybe_report` (post-ejecución): emite `Custom("agent:execute")`
//!   con agent, task_type, éxito, latencia y error — siempre
//!   fire-and-forget, nunca bloquea.
//!
//! `from`: `parameters.nervio_cell` explícito → si no, se infiere de los
//! paths declarados (primer segmento vs convención de nervio.toml) → si
//! no matchea, `hook:autonomous` (bypassea ownership, no conflictos).
//!
//! Config:
//! - `BYEBUT_NERVIO_HOOK` — "off"/"0"/"false" desactiva (default: on).
//! - `BYEBUT_NERVIO_URL` o `RUST_SIDECAR_URL` — base del monolito
//!   (default http://127.0.0.1:8080).
//! - `BYEBUT_NERVIO_GATE` — "on"/"1"/"true" convierte write_intent en
//!   gate bloqueante (default: off = advisory).

use super::{SubagentResult, Task};
use serde_json::json;

const DEFAULT_NERVIO_URL: &str = "http://127.0.0.1:8080";

fn hook_enabled() -> bool {
    std::env::var("BYEBUT_NERVIO_HOOK")
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(true)
}

fn gate_enabled() -> bool {
    std::env::var("BYEBUT_NERVIO_GATE")
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "on" | "1" | "true" | "yes"))
        .unwrap_or(false)
}

fn nervio_url() -> String {
    std::env::var("BYEBUT_NERVIO_URL")
        .or_else(|_| std::env::var("RUST_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_NERVIO_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

/// Extrae paths de `parameters` para una lista de keys (array o CSV).
fn paths_from_keys(task: &Task, keys: &[&str]) -> Vec<String> {
    let mut out = Vec::new();
    for key in keys {
        if let Some(v) = task.parameters.get(*key) {
            match v {
                serde_json::Value::Array(arr) => {
                    out.extend(arr.iter().filter_map(|x| x.as_str().map(String::from)));
                }
                serde_json::Value::String(s) => {
                    out.extend(
                        s.split(',')
                            .map(|p| p.trim().to_string())
                            .filter(|p| !p.is_empty()),
                    );
                }
                _ => {}
            }
        }
    }
    out
}

fn context_paths(task: &Task) -> Vec<String> {
    task.context
        .as_ref()
        .and_then(|ctx| ctx.get("paths"))
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.as_str().map(String::from)).collect())
        .unwrap_or_default()
}

/// Agentes cuyo contrato es solo-lectura: sus `paths` son targets a
/// inspeccionar, nunca archivos a modificar. Declarar write_intent por
/// ellos generaba rejects falsos de la médula (ownership conflict).
const READ_ONLY_AGENTS: &[&str] = &[
    "RepoInspectorAgent",
    "DocFreshnessAgent",
    "SemanticReviewAgent",
    "EnvMeshAgent",
    "ObservabilityAgent",
    "GuardianBriefingAgent",
    "ContextAgent",
    "ContextBrokerAgent",
    "WebSearchAgent",
    "DocumentationAgent",
    "CodeAnalysisAgent",
    "InsightsAgent",
    "MarketAgent",
    "PredictionsAgent",
    "TechnologyAgent",
    "CreativityAgent",
    "WorkflowAgent",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum IoIntent {
    Read,
    Write,
    None,
}

/// Resuelve la intención de E/S del task y los paths asociados.
/// - `parameters.nervio_intent`: "read" | "write" | "none" (explícito).
/// - `write_paths`/`files`/`targets`/`allowed_files` → write.
/// - `read_paths`/`read_files` → read.
/// - `paths` a secas → read si el agente es read-only, si no write
///   (conservador: pedir permiso de más antes que de menos).
fn io_intent(task: &Task, agent_name: &str) -> (IoIntent, Vec<String>) {
    if let Some(v) = task.parameters.get("nervio_intent").and_then(|v| v.as_str()) {
        match v.trim().to_lowercase().as_str() {
            "read" | "readonly" => {
                let mut p = paths_from_keys(task, &["read_paths", "read_files", "paths"]);
                p.extend(context_paths(task));
                p.sort();
                p.dedup();
                return (IoIntent::Read, p);
            }
            "write" => {
                let mut p = paths_from_keys(
                    task,
                    &["write_paths", "files", "targets", "allowed_files", "paths"],
                );
                p.extend(context_paths(task));
                p.sort();
                p.dedup();
                return (IoIntent::Write, p);
            }
            "none" | "off" | "skip" => return (IoIntent::None, Vec::new()),
            _ => {}
        }
    }
    let mut write = paths_from_keys(task, &["write_paths", "files", "targets", "allowed_files"]);
    if !write.is_empty() {
        write.extend(context_paths(task));
        write.sort();
        write.dedup();
        return (IoIntent::Write, write);
    }
    let mut read = paths_from_keys(task, &["read_paths", "read_files", "paths"]);
    read.extend(context_paths(task));
    read.sort();
    read.dedup();
    if read.is_empty() {
        return (IoIntent::None, Vec::new());
    }
    let intent = if READ_ONLY_AGENTS.contains(&agent_name) {
        IoIntent::Read
    } else {
        IoIntent::Write
    };
    (intent, read)
}

/// Todos los paths declarados por el task (telemetría, sin distinción
/// lectura/escritura).
fn declared_paths(task: &Task) -> Vec<String> {
    let mut out = paths_from_keys(
        task,
        &["paths", "files", "targets", "write_paths", "read_paths", "allowed_files"],
    );
    out.extend(context_paths(task));
    out.sort();
    out.dedup();
    out
}

/// Célula Nervio para este task: `parameters.nervio_cell` explícito;
/// si no, se infiere del primer segmento de los paths declarados
/// (misma convención que `.nervio/nervio.toml`); si no matchea,
/// `hook:autonomous` (bypassea ownership, mantiene conflictos).
fn cell_for(task: &Task) -> String {
    if let Some(c) = task
        .parameters
        .get("nervio_cell")
        .and_then(|v| v.as_str())
    {
        return c.to_string();
    }
    for p in declared_paths(task) {
        let seg = p.trim_start_matches(['/', '\\']).split(['/', '\\']).next().unwrap_or("");
        let cell = match seg {
            "rust-sidecar" => Some("rust-sidecar"),
            "rust-autonomous-sidecar" => Some("rust-autonomous"),
            "rust-prediction-sidecar" => Some("rust-prediction"),
            "rust-media-sidecar" => Some("rust-media"),
            "rust-game-dev-sidecar" => Some("rust-game-dev"),
            "rust-shared-modules" | "rust-sidecar-core" | "rust-dev-core-gateway"
            | "Cargo.toml" | "Cargo.lock" => Some("rust-shared"),
            "landing-next" | "server" | "client" => Some("web"),
            "docs" | "AGENTS.md" | "README.md" => Some("docs"),
            ".agents" | ".devin" => Some("skills"),
            ".nervio" => Some("nervio"),
            "scripts" => Some("scripts"),
            _ => None,
        };
        if let Some(c) = cell {
            return c.to_string();
        }
    }
    "hook:autonomous".to_string()
}

pub(crate) async fn post_event(payload: serde_json::Value) -> Result<serde_json::Value, String> {
    let url = format!("{}/api/swarm/nervio/event", nervio_url());
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(4))
        .build()
        .map_err(|e| e.to_string())?;
    let mut req = client.post(&url).json(&payload);
    // :8080 exige X-Sidecar-Key en rutas protegidas — sin header da 401.
    if let Some(key) = std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty())
    {
        req = req.header("X-Sidecar-Key", key);
    }
    let resp = req.send().await.map_err(|e| e.to_string())?;
    let status = resp.status();
    let body = resp.json::<serde_json::Value>().await.unwrap_or(json!({}));
    if status.is_success() {
        Ok(body)
    } else {
        Err(format!("HTTP {status}: {body}"))
    }
}

/// ¿La respuesta del endpoint trae una decisión `reject`?
/// El endpoint devuelve `decisions: [{"kind": "admit"|"reject"|..., "reasons": [...]}]`.
fn has_reject(resp: &serde_json::Value) -> bool {
    resp.get("decisions")
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .any(|d| d.get("kind").and_then(|k| k.as_str()) == Some("reject"))
        })
        .unwrap_or(false)
}

/// Pre-ejecución: si el task declara paths, pide admisión a la médula.
/// Devuelve `true` si la ejecución puede seguir. Con gate off siempre
/// devuelve true (el POST sale en background). Con gate on espera la
/// respuesta y bloquea si la médula rechazó.
pub(crate) async fn maybe_intent(task: &Task, agent_name: &str) -> bool {
    if !hook_enabled() {
        return true;
    }
    let (intent, paths) = io_intent(task, agent_name);
    if paths.is_empty() || intent == IoIntent::None {
        return true;
    }
    let from = cell_for(task);

    // Lectura: evento Custom — la médula solo le hace routing, no
    // decide_write_intent → no hay reject por ownership falso.
    if intent == IoIntent::Read {
        let payload = json!({
            "from": from,
            "kind": "custom:agent:read_intent",
            "task": task.task_id,
            "paths": paths,
            "note": format!("agent:{agent_name} task_type:{}", task.task_type),
        });
        tokio::spawn(async move {
            if let Err(e) = post_event(payload).await {
                tracing::debug!("nervio hook: read_intent failed (non-blocking): {}", e);
            }
        });
        return true;
    }

    let payload = json!({
        "from": from,
        "kind": "write_intent",
        "task": task.task_id,
        "paths": paths,
        "note": format!("agent:{agent_name} task_type:{}", task.task_type),
    });
    if !gate_enabled() {
        tokio::spawn(async move {
            if let Err(e) = post_event(payload).await {
                tracing::debug!("nervio hook: intent failed (non-blocking): {}", e);
            }
        });
        return true;
    }
    match post_event(payload).await {
        Ok(resp) => {
            if has_reject(&resp) {
                tracing::warn!(
                    "nervio gate: write_intent rechazado para {} ({})",
                    task.task_id, agent_name
                );
                false
            } else {
                true
            }
        }
        Err(e) => {
            // Fail-open: si Nervio está caído no frenamos el enjambre.
            tracing::debug!("nervio gate: intent check failed (fail-open): {}", e);
            true
        }
    }
}

/// Post-ejecución: evento `agent:execute` con el resultado. Siempre
/// fire-and-forget — la telemetría nunca rompe la ejecución.
pub(crate) fn maybe_report(task: &Task, agent_name: &str, result: &SubagentResult) {
    if !hook_enabled() {
        return;
    }
    let note = json!({
        "agent": agent_name,
        "task_type": task.task_type,
        "success": result.success,
        "execution_time_ms": result.execution_time_ms,
        "error": result.error,
        "agent_name_param": task.agent_name,
        "nervio_cell": cell_for(task),
        "repo": crate::repo_scope::resolved_repo(task),
    });
    let payload = json!({
        "from": "hook:autonomous",
        "kind": "custom:agent:execute",
        "task": task.task_id,
        "paths": declared_paths(task),
        "note": serde_json::to_string(&note).unwrap_or_default(),
    });
    let agent = agent_name.to_string();
    tokio::spawn(async move {
        match post_event(payload).await {
            Ok(_) => tracing::debug!("nervio hook: reported {} execution", agent),
            Err(e) => tracing::debug!("nervio hook: report failed (non-blocking): {}", e),
        }
    });

    // Señal de trabajo real para la médula: una ejecución exitosa con
    // intención de ESCRITURA es un `implement` — alimenta el grafo/handoff
    // con progreso verificable. Las lecturas no implementan nada.
    if result.success {
        let (intent, paths) = io_intent(task, agent_name);
        if intent == IoIntent::Write && !paths.is_empty() {
            let impl_payload = json!({
                "from": "hook:autonomous",
                "kind": "implement",
                "task": task.task_id,
                "paths": paths,
                "note": format!("agent:{agent_name} task_type:{} exec_ms:{}", task.task_type, result.execution_time_ms),
            });
            tokio::spawn(async move {
                if let Err(e) = post_event(impl_payload).await {
                    tracing::debug!("nervio hook: implement event failed (non-blocking): {}", e);
                }
            });
        }
    }
}
