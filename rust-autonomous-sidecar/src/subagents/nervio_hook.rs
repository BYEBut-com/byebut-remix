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
//!   `nervio_intent:"none"` saltea el intent solo en tareas no mutantes. El
//!   gate bloqueante está activo por defecto; `BYEBUT_NERVIO_GATE=off` es
//!   advisory y los fallos de transporte bloquean writes.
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
//! - `BYEBUT_NERVIO_GATE` — "off"/"0"/"false" desactiva el gate bloqueante
//!   (default: on; errores de transporte bloquean writes).

use super::{SubagentResult, Task};
use crate::event_hub::publish_handoff;
use serde_json::json;

const DEFAULT_NERVIO_URL: &str = "http://127.0.0.1:8080";

fn hook_enabled() -> bool {
    std::env::var("BYEBUT_NERVIO_HOOK")
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true)
}

fn gate_enabled() -> bool {
    std::env::var("BYEBUT_NERVIO_GATE")
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true)
}

fn nervio_url() -> String {
    std::env::var("BYEBUT_NERVIO_URL")
        .or_else(|_| std::env::var("RUST_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_NERVIO_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

// ============================================================================
// MÉTRICAS DEL GATE (visibilidad NERVIO — B7)
// ============================================================================
//
// Contadores atómicos del hook: qué decide la médula sobre los write_intent
// y cuánto tarda el POST. Antes el gate era una caja negra — un reject o un
// fail-closed solo dejaba un tracing::warn/error. `gate_stats()` los expone
// en GET /api/v1/subagents/nervio/stats.

use std::sync::atomic::{AtomicU64, Ordering};

static GATE_INTENTS: AtomicU64 = AtomicU64::new(0); // write_intent que llegaron a la médula
static GATE_ADMITTED: AtomicU64 = AtomicU64::new(0);
static GATE_REJECTED: AtomicU64 = AtomicU64::new(0);
static GATE_FAIL_CLOSED: AtomicU64 = AtomicU64::new(0); // transporte/HTTP error → write bloqueado
static GATE_ADVISORY: AtomicU64 = AtomicU64::new(0); // gate off: fire-and-forget
static GATE_READ_INTENTS: AtomicU64 = AtomicU64::new(0); // read_intent (no bloquea)
static GATE_LOCAL_REJECTS: AtomicU64 = AtomicU64::new(0); // writer sin paths (reject local, sin POST)
static GATE_LATENCY_US_SUM: AtomicU64 = AtomicU64::new(0);
static GATE_LATENCY_COUNT: AtomicU64 = AtomicU64::new(0);
static GATE_REPORTS: AtomicU64 = AtomicU64::new(0); // agent:execute reportados

fn record_gate_latency(start: std::time::Instant) {
    GATE_LATENCY_US_SUM.fetch_add(start.elapsed().as_micros() as u64, Ordering::Relaxed);
    GATE_LATENCY_COUNT.fetch_add(1, Ordering::Relaxed);
}

/// Snapshot de las métricas del gate NERVIO para el endpoint de status.
pub fn gate_stats() -> serde_json::Value {
    let intents = GATE_INTENTS.load(Ordering::Relaxed);
    let latency_n = GATE_LATENCY_COUNT.load(Ordering::Relaxed);
    let latency_avg_ms = if latency_n > 0 {
        GATE_LATENCY_US_SUM.load(Ordering::Relaxed) as f64 / latency_n as f64 / 1000.0
    } else {
        0.0
    };
    serde_json::json!({
        "hook_enabled": hook_enabled(),
        "gate_enabled": gate_enabled(),
        "nervio_url": nervio_url(),
        "write_intents": intents,
        "admitted": GATE_ADMITTED.load(Ordering::Relaxed),
        "rejected": GATE_REJECTED.load(Ordering::Relaxed),
        "fail_closed": GATE_FAIL_CLOSED.load(Ordering::Relaxed),
        "advisory": GATE_ADVISORY.load(Ordering::Relaxed),
        "read_intents": GATE_READ_INTENTS.load(Ordering::Relaxed),
        "local_rejects": GATE_LOCAL_REJECTS.load(Ordering::Relaxed),
        "agent_reports": GATE_REPORTS.load(Ordering::Relaxed),
        "reject_rate": if intents > 0 {
            GATE_REJECTED.load(Ordering::Relaxed) as f64 / intents as f64
        } else { 0.0 },
        "gate_latency_avg_ms": latency_avg_ms,
        "gate_latency_samples": latency_n,
    })
}

/// Extrae paths de `parameters` para una lista de keys (array o CSV).
fn paths_from_keys(task: &Task, keys: &[&str]) -> Vec<String> {
    let mut out = Vec::new();
    for key in keys {
        if let Some(v) = task.parameters.get(*key) {
            match v {
                serde_json::Value::Array(arr) => {
                    out.extend(arr.iter().filter_map(|value| {
                        value
                            .as_str()
                            .or_else(|| value.get("path").and_then(|path| path.as_str()))
                            .map(String::from)
                    }));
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

fn write_paths(task: &Task, agent_name: &str) -> Vec<String> {
    let mut paths = paths_from_keys(
        task,
        &[
            "write_paths",
            "write_path",
            "files",
            "targets",
            "allowed_files",
        ],
    );
    if !is_read_only(task, agent_name) {
        paths.extend(
            task.parameters
                .get("file_path")
                .and_then(|value| value.as_str())
                .map(str::to_string),
        );
        paths.extend(proposal_paths(task));
    }
    paths.sort();
    paths.dedup();
    paths
}

fn proposal_paths(task: &Task) -> Vec<String> {
    task.parameters
        .get("proposal")
        .and_then(|proposal| {
            proposal.get("files").or_else(|| {
                proposal
                    .get("evidence")
                    .and_then(|evidence| evidence.get("files"))
            })
        })
        .and_then(|files| files.as_array())
        .into_iter()
        .flatten()
        .filter_map(|file| file.as_str())
        .map(|file| file.split(" (").next().unwrap_or(file).to_string())
        .collect()
}

fn context_paths(task: &Task) -> Vec<String> {
    task.context
        .as_ref()
        .and_then(|ctx| ctx.get("paths"))
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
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

/// Read-only efectivo: lista explícita O contrato `write_scope: "read_only"`
/// en agent_contracts (fuente de verdad — antes la lista estaba hardcodeada
/// y 21 agentes read_only del contrato quedaban fuera → sus `paths` de
/// inspección se convertían en write_intent → rejects falsos de la médula).
fn is_read_only(task: &Task, agent_name: &str) -> bool {
    if agent_name == "AutoRepairAgent" {
        return matches!(
            task.parameters
                .get("mode")
                .and_then(|value| value.as_str())
                .unwrap_or("scan"),
            "scan" | "propose"
        );
    }
    READ_ONLY_AGENTS.contains(&agent_name)
        || crate::agent_contracts::contract_for(agent_name)
            .is_some_and(|c| c.write_scope == "read_only")
}

fn requires_workspace_paths(task: &Task, agent_name: &str) -> bool {
    if agent_name == "AutoRepairAgent" {
        return !matches!(
            task.parameters
                .get("mode")
                .and_then(|value| value.as_str())
                .unwrap_or("scan"),
            "scan" | "propose" | "restart_service"
        );
    }
    crate::agent_contracts::contract_for(agent_name)
        .is_some_and(|contract| contract.write_scope == "workspace_write")
}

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
    // Agentes read-only: TODAS las keys de paths declaradas son targets de
    // inspección, nunca writes — `files`/`targets`/`allowed_files` no deben
    // convertirse en write_intent (generaban rejects falsos del gate).
    let read_only = is_read_only(task, agent_name);
    if let Some(v) = task
        .parameters
        .get("nervio_intent")
        .and_then(|v| v.as_str())
    {
        match v.trim().to_lowercase().as_str() {
            "read" | "readonly" => {
                if agent_name == "AutoRepairAgent"
                    && requires_workspace_paths(task, agent_name)
                {
                    let mut p = write_paths(task, agent_name);
                    p.extend(paths_from_keys(task, &["paths"]));
                    p.extend(context_paths(task));
                    p.sort();
                    p.dedup();
                    return (IoIntent::Write, p);
                }
                let mut p = paths_from_keys(task, &["read_paths", "read_files", "paths"]);
                p.extend(context_paths(task));
                p.sort();
                p.dedup();
                return (IoIntent::Read, p);
            }
            "write" => {
                let mut p = write_paths(task, agent_name);
                p.extend(paths_from_keys(task, &["paths"]));
                p.extend(context_paths(task));
                p.sort();
                p.dedup();
                return (IoIntent::Write, p);
            }
            "none" | "off" | "skip" => {
                if agent_name == "AutoRepairAgent"
                    && requires_workspace_paths(task, agent_name)
                {
                    let mut p = write_paths(task, agent_name);
                    p.extend(context_paths(task));
                    p.sort();
                    p.dedup();
                    return (IoIntent::Write, p);
                }
                return (IoIntent::None, Vec::new());
            }
            _ => {}
        }
    }
    if read_only {
        let mut p = paths_from_keys(
            task,
            &[
                "read_paths",
                "read_files",
                "paths",
                "files",
                "targets",
                "allowed_files",
                "write_paths",
                "write_path",
                "target_path",
            ],
        );
        p.extend(
            task.parameters
                .get("file_path")
                .and_then(|v| v.as_str())
                .map(str::to_string),
        );
        p.extend(proposal_paths(task));
        p.extend(context_paths(task));
        p.sort();
        p.dedup();
        return (IoIntent::Read, p);
    }
    // Agentes `delegates_http`/`llm_generate`: por contrato no mutan el
    // workspace — su salida va por HTTP a otro servicio o se devuelve como
    // texto. Sus `files`/`paths`/`targets`/`file`/`path` son fuentes de
    // LECTURA (DocsVerifierAgent verificando claims, DocumentationAgent
    // investigando, etc.) y Convertirlos en write_intent generaba rejects
    // falsos de la médula (mission steering-docs-rebuild, 2026-12-19).
    // Write intent solo con keys de escritura explícitas o `file_path`
    // (conservador: ante la duda, pedir permiso de más).
    let delegates = crate::agent_contracts::contract_for(agent_name)
        .is_some_and(|c| matches!(c.write_scope, "delegates_http" | "llm_generate"));
    if delegates {
        let mut read = paths_from_keys(
            task,
            &[
                "read_paths",
                "read_files",
                "paths",
                "files",
                "targets",
                "allowed_files",
                "file",
                "path",
            ],
        );
        read.extend(context_paths(task));
        read.sort();
        read.dedup();
        let mut write = paths_from_keys(task, &["write_paths", "write_path", "target_path"]);
        write.extend(
            task.parameters
                .get("file_path")
                .and_then(|v| v.as_str())
                .map(str::to_string),
        );
        write.extend(proposal_paths(task));
        // `write_report:true` → único write local del agente
        // (reports/docs-verify-<ts>.json).
        if task
            .parameters
            .get("write_report")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            write.push("reports/".to_string());
        }
        if write.is_empty() {
            return if read.is_empty() {
                (IoIntent::None, Vec::new())
            } else {
                (IoIntent::Read, read)
            };
        }
        write.sort();
        write.dedup();
        return (IoIntent::Write, write);
    }
    let mut write = write_paths(task, agent_name);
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
    let intent = if is_read_only(task, agent_name) {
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
        &[
            "paths",
            "files",
            "targets",
            "write_paths",
            "write_path",
            "read_paths",
            "allowed_files",
            "target_path",
        ],
    );
    out.extend(proposal_paths(task));
    out.extend(
        task.parameters
            .get("file_path")
            .and_then(|value| value.as_str())
            .map(str::to_string),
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
    if let Some(c) = task.parameters.get("nervio_cell").and_then(|v| v.as_str()) {
        return c.to_string();
    }
    // Multi-célula: si los paths declarados mapean a MÁS de una célula
    // dueña (p.ej. docs/audits + landing-next en la misma misión), ninguna
    // célula única posee todo → `hook:autonomous` (bypassea ownership,
    // mantiene el chequeo de conflictos). Antes devolvía la primera celda
    // que matcheaba y la médula rechazaba los paths de las demás
    // (goal cbb3bdfa, 2026-12-09).
    let mut matched: Vec<&'static str> = Vec::new();
    for p in declared_paths(task) {
        let seg = p
            .trim_start_matches(['/', '\\'])
            .split(['/', '\\'])
            .next()
            .unwrap_or("");
        let cell = match seg {
            "rust-sidecar" => Some("rust-sidecar"),
            "rust-autonomous-sidecar" => Some("rust-autonomous"),
            "rust-prediction-sidecar" => Some("rust-prediction"),
            "rust-media-sidecar" => Some("rust-media"),
            "rust-game-dev-sidecar" => Some("rust-game-dev"),
            "rust-pnl-sidecar" => Some("rust-pnl"),
            "rust-llm-sidecar" => Some("rust-llm"),
            "rust-shared-modules"
            | "rust-sidecar-core"
            | "rust-dev-core-gateway"
            | "Cargo.toml"
            | "Cargo.lock"
            | "ecosystem.config.cjs"
            | "ecosystem.config.js"
            | "ecosystem.config.mjs" => Some("rust-shared"),
            "landing-next" | "server" | "client" => Some("web"),
            "device-agent" => Some("device-agent"),
            "docs" | "AGENTS.md" | "README.md" => Some("docs"),
            ".agents" | ".devin" => Some("skills"),
            ".nervio" => Some("nervio"),
            "scripts" | "reports" => Some("scripts"),
            _ => None,
        };
        if let Some(c) = cell {
            if !matched.contains(&c) {
                matched.push(c);
            }
        }
    }
    if matched.len() == 1 {
        return matched[0].to_string();
    }
    "hook:autonomous".to_string()
}

pub async fn post_event(payload: serde_json::Value) -> Result<serde_json::Value, String> {
    let url = format!("{}/api/swarm/nervio/event", nervio_url());
    let client = reqwest::Client::builder()
        // 4s abortaba con la máquina cargada (:8080 Express + builds
        // concurrentes → POST >4s → "error sending request" →
        // nervio_handoff_failed en duos). 15s da margen; el gate de
        // política sigue siendo fail-closed, solo espera más la resp.
        .timeout(std::time::Duration::from_secs(15))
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

/// Razones de las decisiones `reject` en la respuesta del endpoint.
/// El endpoint devuelve `decisions: [{"kind": "admit"|"reject"|..., "reason": "...", "reasons": [...]}]`.
fn reject_reasons(resp: &serde_json::Value) -> Vec<String> {
    resp.get("decisions")
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|d| d.get("kind").and_then(|k| k.as_str()) == Some("reject"))
                .filter_map(|d| {
                    d.get("reason")
                        .and_then(|r| r.as_str())
                        .map(str::to_string)
                        .or_else(|| {
                            d.get("reasons")
                                .and_then(|r| r.as_array())
                                .map(|rs| {
                                    rs.iter()
                                        .filter_map(|x| x.as_str())
                                        .collect::<Vec<_>>()
                                        .join("; ")
                                })
                        })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// ¿El reject es por conflicto de commitment (transitorio, otro task
/// tiene el lease)? Esos sí valen retry — ownership/unknown cell son
/// permanentes y reintentar solo quema budget.
fn is_commitment_conflict(reasons: &[String]) -> bool {
    reasons.iter().any(|r| {
        r.contains("conflict") || r.contains("commitment") || r.contains("open commitment")
    })
}

/// Pre-ejecución: los writers requieren paths y admisión de la médula.
/// `Ok(())` si la ejecución puede seguir; `Err(reason)` si la médula
/// rechazó ("rejected: ...") o no respondió ("unreachable: ...") —
/// el caller distingue política de infraestructura en el mensaje.
/// Con gate off el POST es advisory; con gate on espera la respuesta
/// y bloquea ante reject/error (fail-closed tras agotar retries).
pub(crate) async fn maybe_intent(task: &Task, agent_name: &str) -> Result<(), String> {
    if !hook_enabled() {
        return Ok(());
    }
    let (intent, paths) = io_intent(task, agent_name);
    if paths.is_empty() || intent == IoIntent::None {
        // Fail-closed solo cuando el task declara intención de ESCRITURA
        // sin paths (o ninguna IO en un agente con write_scope de writer).
        // Un intent Read sin paths no escribe nada — no hay nada que gatear
        // (DocFreshnessAgent/ImprovementDiscoveryAgent son workspace_write
        // por capacidad pero esta task solo lee → antes reject falso).
        if intent != IoIntent::Read && requires_workspace_paths(task, agent_name) {
            tracing::error!(
                "nervio gate: writer {} no declaró paths para la tarea {}",
                agent_name,
                task.task_id
            );
            GATE_LOCAL_REJECTS.fetch_add(1, Ordering::Relaxed);
            return Err("no_declared_paths".to_string());
        }
        return Ok(());
    }
    let from = cell_for(task);

    // Lectura: evento Custom — la médula solo le hace routing, no
    // decide_write_intent → no hay reject por ownership falso.
    if intent == IoIntent::Read {
        GATE_READ_INTENTS.fetch_add(1, Ordering::Relaxed);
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
        return Ok(());
    }

    let payload = json!({
        "from": from,
        "kind": "write_intent",
        "task": task.task_id,
        "paths": paths,
        "note": format!("agent:{agent_name} task_type:{}", task.task_type),
    });
    if !gate_enabled() {
        GATE_ADVISORY.fetch_add(1, Ordering::Relaxed);
        tokio::spawn(async move {
            if let Err(e) = post_event(payload).await {
                tracing::debug!("nervio hook: intent failed (non-blocking): {}", e);
            }
        });
        return Ok(());
    }
    GATE_INTENTS.fetch_add(1, Ordering::Relaxed);
    let gate_start = std::time::Instant::now();
    // Conflictos de commitment son transitorios: otro task tiene el
    // write-intent lease sobre paths solapados y lo libera al terminar
    // (o por TTL 3h). Reintentar con backoff convierte la mayoría de los
    // rejects en éxitos demorados en vez de fallos instantáneos —
    // ImprovementDiscoveryAgent/OracleScribeAgent/ChiefOfStaffAgent
    // perdían ejecuciones enteras por una colisión de segundos.
    // Rejects permanentes (ownership, unknown cell) fallan sin retry.
    // Errores de transporte (médula reiniciando/ocupada) SÍ reintentan:
    // fail-closed sigue vigente pero solo tras agotar los intentos —
    // antes un restart de :8080 de segundos mataba writes legítimos.
    const GATE_RETRY_ATTEMPTS: u32 = 3;
    const GATE_RETRY_DELAY_MS: u64 = 20_000;
    let mut last_reasons: Vec<String> = Vec::new();
    let mut last_transport_err: Option<String> = None;
    for attempt in 0..=GATE_RETRY_ATTEMPTS {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(GATE_RETRY_DELAY_MS)).await;
        }
        match post_event(payload.clone()).await {
            Ok(resp) => {
                record_gate_latency(gate_start);
                let reasons = reject_reasons(&resp);
                if reasons.is_empty() {
                    GATE_ADMITTED.fetch_add(1, Ordering::Relaxed);
                    return Ok(());
                }
                last_reasons = reasons;
                last_transport_err = None;
                if !is_commitment_conflict(&last_reasons) || attempt == GATE_RETRY_ATTEMPTS {
                    break;
                }
                tracing::info!(
                    "nervio gate: write_intent en conflicto de commitment para {} ({}) — retry {}/{}",
                    task.task_id,
                    agent_name,
                    attempt + 1,
                    GATE_RETRY_ATTEMPTS
                );
            }
            Err(e) => {
                record_gate_latency(gate_start);
                last_transport_err = Some(e.clone());
                if attempt == GATE_RETRY_ATTEMPTS {
                    GATE_FAIL_CLOSED.fetch_add(1, Ordering::Relaxed);
                    tracing::error!(
                        "nervio gate: intent check failed (fail-closed tras {} intentos): {}",
                        GATE_RETRY_ATTEMPTS + 1,
                        e
                    );
                    return Err(format!("unreachable: {e}"));
                }
                tracing::warn!(
                    "nervio gate: intent check sin respuesta para {} ({}) — retry {}/{}: {}",
                    task.task_id,
                    agent_name,
                    attempt + 1,
                    GATE_RETRY_ATTEMPTS,
                    e
                );
            }
        }
    }
    if let Some(e) = last_transport_err {
        if last_reasons.is_empty() {
            GATE_FAIL_CLOSED.fetch_add(1, Ordering::Relaxed);
            return Err(format!("unreachable: {e}"));
        }
    }
    GATE_REJECTED.fetch_add(1, Ordering::Relaxed);
    tracing::warn!(
        "nervio gate: write_intent rechazado para {} ({}) — {:?}",
        task.task_id,
        agent_name,
        last_reasons
    );
    Err(format!("rejected: {}", last_reasons.join("; ")))
}

/// Libera los write-intents Nervio de tasks interrumpidas por restart:
/// emite un `implement` por task_id — la médula cierra los leases
/// `nervio:write-intent` con ese task. Reintenta hasta `attempts` veces
/// esperando `base_delay_secs + intento*step` entre rondas (el :8080
/// puede tardar en aceptar tras un restart). Best-effort: devuelve
/// cuántos releases se emitieron OK en la última ronda.
pub async fn release_interrupted_write_intents(
    task_ids: &[String],
    attempts: u32,
    base_delay_secs: u64,
) -> usize {
    if task_ids.is_empty() {
        return 0;
    }
    let mut released = 0usize;
    'outer: for attempt in 0..attempts.max(1) {
        tokio::time::sleep(std::time::Duration::from_secs(
            base_delay_secs + u64::from(attempt) * 3,
        ))
        .await;
        released = 0;
        for task_id in task_ids {
            let payload = json!({
                "from": "hook:autonomous",
                "kind": "implement",
                "task": task_id,
                "paths": [],
                "note": "release write_intent de task interrumpida por restart",
            });
            if post_event(payload).await.is_ok() {
                released += 1;
            }
        }
        if released == task_ids.len() {
            break 'outer;
        }
    }
    released
}

pub(crate) async fn handoff(task: &Task, from_agent: &str, to_agent: &str) -> Result<(), String> {
    // MultiAgentCapture: publicar handoff al event hub
    publish_handoff(from_agent, to_agent, &task.task_id);

    if !hook_enabled() {
        return Ok(());
    }
    let payload = json!({
        "from": "hook:autonomous",
        "kind": "custom:agent:handoff",
        "task": task.task_id,
        "paths": declared_paths(task),
        "note": format!("from_agent:{from_agent};to_agent:{to_agent}"),
    });
    post_event(payload).await.map(|_| ())
}

/// Post-ejecución: evento `agent:execute` con el resultado. Siempre
/// fire-and-forget — la telemetría nunca rompe la ejecución.
pub(crate) fn maybe_report(task: &Task, agent_name: &str, result: &SubagentResult) {
    if !hook_enabled() {
        return;
    }
    GATE_REPORTS.fetch_add(1, Ordering::Relaxed);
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

    // Toda ejecución con intención de ESCRITURA cierra su commitment, aunque
    // la tarea termine con error. Sin este cierre, un fallo deja el path
    // reservado y bloquea el siguiente round de reparación.
    let (intent, paths) = io_intent(task, agent_name);
    if intent == IoIntent::Write && !paths.is_empty() {
        let impl_payload = json!({
            "from": "hook:autonomous",
            "kind": "implement",
            "task": task.task_id,
            "paths": paths,
            "note": format!(
                "agent:{agent_name} task_type:{} success:{} exec_ms:{}",
                task.task_type,
                result.success,
                result.execution_time_ms
            ),
        });
        tokio::spawn(async move {
            if let Err(e) = post_event(impl_payload).await {
                tracing::debug!("nervio hook: implement event failed (non-blocking): {}", e);
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::{IoIntent, io_intent, requires_workspace_paths};
    use crate::subagents::Task;
    use serde_json::json;
    use std::collections::HashMap;

    fn task(parameters: serde_json::Value) -> Task {
        Task {
            task_id: "nervio-hook-test".to_string(),
            task_type: "test".to_string(),
            parameters: parameters
                .as_object()
                .expect("test parameters object")
                .iter()
                .map(|(key, value)| (key.clone(), value.clone()))
                .collect::<HashMap<_, _>>(),
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    #[test]
    fn writer_paths_cover_patch_and_codegen_contracts() {
        let patch = task(json!({"file_path":"src/patch.rs"}));
        assert_eq!(
            io_intent(&patch, "PatchAgent"),
            (IoIntent::Write, vec!["src/patch.rs".to_string()])
        );

        let codegen = task(json!({
            "allowed_files":[{"path":"src/generated.rs","mode":"Create"}]
        }));
        assert_eq!(
            io_intent(&codegen, "CodeGenerationAgent"),
            (IoIntent::Write, vec!["src/generated.rs".to_string()])
        );
    }

    #[test]
    fn read_only_paths_do_not_become_write_intents() {
        let reader = task(json!({"paths":["src/input.rs"]}));
        assert_eq!(
            io_intent(&reader, "RepoInspectorAgent"),
            (IoIntent::Read, vec!["src/input.rs".to_string()])
        );
    }

    #[test]
    fn auto_repair_mode_controls_intent_and_cannot_downgrade_writes() {
        let scan = task(json!({"mode":"scan","file_path":"src/lib.rs"}));
        assert_eq!(
            io_intent(&scan, "AutoRepairAgent"),
            (IoIntent::Read, vec!["src/lib.rs".to_string()])
        );

        let write = task(json!({"mode":"verify_repair","file_path":"src/lib.rs"}));
        assert_eq!(
            io_intent(&write, "AutoRepairAgent"),
            (IoIntent::Write, vec!["src/lib.rs".to_string()])
        );
        assert!(requires_workspace_paths(&write, "AutoRepairAgent"));

        for intent in ["read", "none"] {
            let downgraded = task(json!({
                "mode":"verify_repair",
                "file_path":"src/lib.rs",
                "nervio_intent":intent
            }));
            assert_eq!(
                io_intent(&downgraded, "AutoRepairAgent"),
                (IoIntent::Write, vec!["src/lib.rs".to_string()])
            );
        }

        let restart = task(json!({
            "mode":"restart_service",
            "service_name":"byebut-api"
        }));
        assert_eq!(
            io_intent(&restart, "AutoRepairAgent"),
            (IoIntent::None, Vec::new())
        );
        assert!(!requires_workspace_paths(&restart, "AutoRepairAgent"));
    }

    #[test]
    fn swarm_digest_persistence_uses_declared_output_paths() {
        let digest = task(json!({
            "write_paths":[
                ".agents/data/swarm-digest-state.json",
                ".agents/data/swarm-digest.json",
                "reports"
            ]
        }));
        assert_eq!(
            io_intent(&digest, "SwarmDigestAgent"),
            (
                IoIntent::Write,
                vec![
                    ".agents/data/swarm-digest-state.json".to_string(),
                    ".agents/data/swarm-digest.json".to_string(),
                    "reports".to_string()
                ]
            )
        );
        assert!(requires_workspace_paths(&digest, "SwarmDigestAgent"));
    }

    #[test]
    fn delegates_http_files_are_read_targets() {
        // DocsVerifierAgent (delegates_http): files/paths/file/path son
        // docs a verificar — nunca writes. Regresión del reject falso de
        // la médula en mission steering-docs-rebuild (2026-12-19).
        let verifier = task(json!({
            "files":["docs/A.md","docs/B.md"],
            "mode":"fast"
        }));
        assert_eq!(
            io_intent(&verifier, "DocsVerifierAgent"),
            (
                IoIntent::Read,
                vec!["docs/A.md".to_string(), "docs/B.md".to_string()]
            )
        );

        // write_report:true declara el único write local (reports/).
        let with_report = task(json!({
            "files":["docs/A.md"],
            "write_report":true
        }));
        assert_eq!(
            io_intent(&with_report, "DocsVerifierAgent"),
            (IoIntent::Write, vec!["reports/".to_string()])
        );

        // file_path explícito sigue siendo conservador → write.
        let explicit = task(json!({"file_path":"docs/A.md"}));
        assert_eq!(
            io_intent(&explicit, "DocsVerifierAgent"),
            (IoIntent::Write, vec!["docs/A.md".to_string()])
        );
    }
}
