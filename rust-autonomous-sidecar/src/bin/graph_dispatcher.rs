//! graph_dispatcher — consume `.nervio/graph.json` y despacha tasks al swarm.
//!
//! Cierra el loop que faltaba: la médula (nervio) registra tasks con
//! owner/dependencias, pero nadie las tomaba. Este binario:
//!
//! 1. Evento-driven: consumer del bus `byebut:agent_events` (Redis) —
//!    `agent.completed` resuelve nodos in-flight al instante; un tick de
//!    1s detecta cambios en graph.json (mtime) y despierta el dispatch.
//!    Fallback: poll HTTP de in-flight cada `GRAPH_DISPATCH_INTERVAL_SECS`
//!    (reconciliación — cubre eventos perdidos y sidecar restart).
//! 2. Toma nodos `open`/`spec_needed` cuyos `depends_on` están
//!    `done`/`cancelled`.
//! 3. Elige agente por keywords del título/nota + owner (célula nervio).
//! 4. Marca el nodo `doing` y POSTea a `:8084/api/v1/autonomous/execute`
//!    (background → 202 + task_id; el resultado llega por evento).
//! 5. Al completar: nodo → `done` (con nota del agente). Al fallar:
//!    reintenta hasta `GRAPH_MAX_ATTEMPTS` y luego `blocked`.
//!
//! Respeta el kill switch (`.nervio/kill.json` halted) y la capability
//! `local_code_generation` para CodeGenerationAgent. Estado en
//! `.agents/data/graph_dispatcher.json` + log JSONL en
//! `.agents/data/graph_dispatcher.jsonl`.
//!
//! Uso:
//!   cargo run -p rust-autonomous-sidecar --bin graph_dispatcher
//! Env:
//!   SIDECAR_URL=http://127.0.0.1:8084
//!   SIDECAR_API_KEY=...            (fallback: parsear .env raíz / server/.env)
//!   GRAPH_PATH=<abs path>          (default: <repo>/.nervio/graph.json)
//!   GRAPH_DISPATCH_INTERVAL_SECS=30   (fallback poll de in-flight)
//!   GRAPH_EVENT_DRIVEN=0           desactiva el consumer del bus
//!   GRAPH_MAX_PARALLEL=3
//!   GRAPH_MAX_ATTEMPTS=3
//!   GRAPH_DRY_RUN=1                log sin despachar

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

fn repo_root() -> PathBuf {
    // CARGO_MANIFEST_DIR = <repo>/rust-autonomous-sidecar → .. = repo root.
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .canonicalize()
        .unwrap_or_else(|_| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."))
}

fn env_or(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_string())
}

fn env_parse<T: std::str::FromStr>(key: &str, default: T) -> T {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// Lee SIDECAR_API_KEY del entorno o de .env / server/.env (dotenvy ya
/// cargó el entorno del proceso si existe .env en cwd; fallback manual).
fn sidecar_key() -> Option<String> {
    if let Ok(k) = std::env::var("SIDECAR_API_KEY") {
        if !k.trim().is_empty() {
            return Some(k.trim().to_string());
        }
    }
    let root = repo_root();
    for rel in [".env", "server/.env"] {
        let p = root.join(rel);
        if let Ok(content) = std::fs::read_to_string(&p) {
            for line in content.lines() {
                if let Some(v) = line.strip_prefix("SIDECAR_API_KEY=") {
                    let v = v.trim().trim_matches('"').trim_matches('\'');
                    if !v.is_empty() {
                        return Some(v.to_string());
                    }
                }
            }
        }
    }
    None
}

fn load_json(path: &Path) -> Option<Value> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
}

fn save_json_atomic(path: &Path, value: &Value) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let tmp = path.with_extension("json.tmp");
    if let Ok(body) = serde_json::to_string_pretty(value) {
        if std::fs::write(&tmp, body).is_ok() {
            let _ = std::fs::rename(&tmp, path);
        }
    }
}

fn append_jsonl(path: &Path, record: &Value) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        use std::io::Write;
        let _ = writeln!(f, "{}", serde_json::to_string(record).unwrap_or_default());
    }
}

fn kill_halted(root: &Path) -> bool {
    load_json(&root.join(".nervio/kill.json"))
        .and_then(|k| k.get("halted").and_then(|v| v.as_bool()).or_else(|| {
            k.get("status").and_then(|v| v.as_str()).map(|s| s == "halted")
        }))
        .unwrap_or(false)
}

// ─── Routing nodo → agente ──────────────────────────────────────────────

/// (agent_name, task_type, requires_codegen_capability)
fn route_agent(node: &Value) -> (&'static str, &'static str, bool) {
    let title = node
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let note = node
        .get("note")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let owner = node
        .get("owner")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let hay = format!("{} {}", title, note);

    let wants_analysis = [
        "audit", "auditar", "analisis", "analizar", "inspect", "revisar",
        "verificar", "inventario", "grep", "claims", "secretos", "deuda",
    ]
    .iter()
    .any(|k| hay.contains(k));

    // Análisis tiene prioridad sobre escritura débil: "audit ... paginas"
    // es análisis aunque mencione páginas. Escritura fuerte gana siempre.
    let strong_write = [
        "implementar", "implement", "fix", "cerrar", "parchar", "crear",
        "generar", "migracion", "migration", "endpoint", "componente",
        "docker", "compose", "billing", "checkout", "poda", "ocultar",
        "redirect", "workflow", "pipeline", "ci/cd",
    ]
    .iter()
    .any(|k| hay.contains(k));

    let weak_write = ["landing", "pagina", "ci ", "github actions", "page"]
        .iter()
        .any(|k| hay.contains(k));

    if strong_write || (weak_write && !wants_analysis) {
        // Toda escritura pasa por CodeGenerationAgent: es el único con
        // LLM local (Ollama) + WorkspaceWriter real. PatchAgent exige
        // edits {search,replace} pre-calculados — no sirve para specs
        // abiertas de graph.json.
        return ("WorkspaceWriterAgent", "workspace_write", true);
    }

    if wants_analysis {
        return match owner {
            "tester" => ("TestExecutionAgent", "test", false),
            "docs" => ("DocumentationAgent", "document", false),
            "brain" | "swarm" | "growth" => ("PlanningAgent", "plan", false),
            _ => ("RepoInspectorAgent", "repo_inspect", false),
        };
    }

    if weak_write {
        return ("WorkspaceWriterAgent", "workspace_write", true);
    }

    // Defaults por celda owner.
    match owner {
        "brain" | "swarm" | "growth" => ("PlanningAgent", "plan", false),
        "tester" => ("TestExecutionAgent", "test", false),
        "reviewer" | "sentry" => ("RepoInspectorAgent", "repo_inspect", false),
        "docs" => ("DocumentationAgent", "document", false),
        "skills" => ("DocumentationAgent", "document", false),
        "nervio" => ("CompilerFixAgent", "compiler_fix", false),
        _ => ("CodeAnalysisAgent", "analyze", false),
    }
}

// ─── Estado persistente ─────────────────────────────────────────────────

#[derive(Default, serde::Serialize, serde::Deserialize)]
struct DispatcherState {
    /// node_id → { task_id, dispatched_at } (attempts vive en attempts_map
    /// para sobrevivir a reinicios del dispatcher y del sidecar).
    #[serde(default)]
    inflight: HashMap<String, Inflight>,
    /// node_id → cantidad de fallos acumulados (persiste entre retries).
    #[serde(default)]
    attempts_map: HashMap<String, u32>,
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct Inflight {
    task_id: String,
    dispatched_at: String,
}

// ─── HTTP ───────────────────────────────────────────────────────────────

/// AgentCredential VC para el gate agent_vc de :8084 (scope
/// subagents:execute). Dispatcher interno → autonomous-internal con
/// fallback a la genérica dev-tooling.
fn agent_vc() -> Option<String> {
    std::env::var("BYEBUT_AGENT_VC_INTERNAL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("BYEBUT_AGENT_VC")
                .ok()
                .filter(|v| !v.trim().is_empty())
        })
}

async fn post_execute(
    client: &reqwest::Client,
    base: &str,
    key: &str,
    body: Value,
) -> Result<Value, String> {
    let mut req = client
        .post(format!("{}/api/v1/autonomous/execute", base))
        .header("x-sidecar-key", key)
        .header("Content-Type", "application/json");
    if let Some(vc) = agent_vc() {
        req = req.header("x-agent-vc", vc.trim());
    }
    // Firma HMAC por request (anti-TOFU): el guard de :8084 la verifica.
    req = rust_shared_modules::sidecar_auth::sign_reqwest(
        req,
        "POST",
        "/api/v1/autonomous/execute",
    );
    let resp = req
        .json(&body)
        .timeout(Duration::from_secs(30))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = resp.status();
    let data: Value = resp.json().await.unwrap_or(Value::Null);
    if !status.is_success() {
        return Err(format!("HTTP {}: {}", status, data));
    }
    Ok(data)
}

async fn get_task(
    client: &reqwest::Client,
    base: &str,
    key: &str,
    task_id: &str,
) -> Result<Value, String> {
    let path = format!("/api/v1/subagents/tasks/{}", task_id);
    let req = client
        .get(format!("{}/api/v1/subagents/tasks/{}", base, task_id))
        .header("x-sidecar-key", key)
        .timeout(Duration::from_secs(15));
    // Firma HMAC por request: el path firmado excluye query/host.
    let req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "GET", &path);
    let resp = req
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if resp.status().as_u16() == 404 {
        return Err("not_found".to_string());
    }
    resp.json().await.map_err(|e| e.to_string())
}

// ─── Graph helpers ──────────────────────────────────────────────────────

fn node_statuses(graph: &Value) -> HashMap<String, String> {
    graph
        .get("nodes")
        .and_then(|n| n.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|n| {
                    Some((
                        n.get("id")?.as_str()?.to_string(),
                        n.get("status")
                            .and_then(|s| s.as_str())
                            .unwrap_or("open")
                            .to_string(),
                    ))
                })
                .collect()
        })
        .unwrap_or_default()
}

fn deps_satisfied(node: &Value, statuses: &HashMap<String, String>) -> bool {
    node.get("depends_on")
        .and_then(|d| d.as_array())
        .map(|deps| {
            deps.iter().all(|d| {
                d.as_str()
                    .map(|id| {
                        matches!(
                            statuses.get(id).map(|s| s.as_str()),
                            Some("done") | Some("cancelled")
                        )
                    })
                    .unwrap_or(true) // dep desconocido no bloquea
            })
        })
        .unwrap_or(true)
}

fn set_node_status(graph: &mut Value, node_id: &str, status: &str, note_append: Option<&str>) {
    if let Some(nodes) = graph.get_mut("nodes").and_then(|n| n.as_array_mut()) {
        for n in nodes.iter_mut() {
            if n.get("id").and_then(|v| v.as_str()) == Some(node_id) {
                if let Some(obj) = n.as_object_mut() {
                    obj.insert("status".to_string(), json!(status));
                    obj.insert(
                        "updated".to_string(),
                        json!(chrono::Utc::now().to_rfc3339()),
                    );
                    if let Some(note) = note_append {
                        let prev = obj
                            .get("note")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        let merged = if prev.is_empty() {
                            note.to_string()
                        } else {
                            format!("{} | {}", prev, note)
                        };
                        // Cap note length para no inflar graph.json.
                        obj.insert(
                            "note".to_string(),
                            json!(merged.chars().take(500).collect::<String>()),
                        );
                    }
                }
            }
        }
    }
}

fn nodes_open_ready(graph: &Value, statuses: &HashMap<String, String>, state: &DispatcherState) -> usize {
    graph
        .get("nodes")
        .and_then(|n| n.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|n| {
                    n.get("status").and_then(|s| s.as_str()) == Some("open")
                        && !state.inflight.contains_key(n.get("id").and_then(|v| v.as_str()).unwrap_or(""))
                        && deps_satisfied(n, statuses)
                        && state
                            .attempts_map
                            .get(n.get("id").and_then(|v| v.as_str()).unwrap_or(""))
                            .copied()
                            .unwrap_or(0)
                            < 99
                })
                .count()
        })
        .unwrap_or(0)
}

fn node_paths(node: &Value) -> Vec<String> {
    node.get("paths")
        .and_then(|p| p.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default()
}

// ─── Main loop ──────────────────────────────────────────────────────────

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info".into()),
        )
        .init();

    let _ = dotenvy::dotenv();
    // El .env del crate y el raíz del monorepo no siempre son el cwd —
    // las credenciales de agente (BYEBUT_AGENT_VC_*) viven en la raíz.
    let _ = dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/.env"));
    let _ = dotenvy::from_path(concat!(env!("CARGO_MANIFEST_DIR"), "/../.env"));
    let root = repo_root();
    let graph_path = env_or(
        "GRAPH_PATH",
        root.join(".nervio/graph.json").to_string_lossy().as_ref(),
    );
    let graph_path = PathBuf::from(graph_path);
    let state_path = root.join(".agents/data/graph_dispatcher.json");
    let log_path = root.join(".agents/data/graph_dispatcher.jsonl");
    let sidecar = env_or("SIDECAR_URL", "http://127.0.0.1:8084");
    let interval = Duration::from_secs(env_parse("GRAPH_DISPATCH_INTERVAL_SECS", 30u64));
    let max_parallel = env_parse("GRAPH_MAX_PARALLEL", 3usize);
    let max_attempts = env_parse("GRAPH_MAX_ATTEMPTS", 3u32);
    let dry_run = env_or("GRAPH_DRY_RUN", "0") == "1";
    // GRAPH_LLM=off → modo determinista: solo agentes sin LLM
    // (PatchAgent, RepoInspectorAgent, TestExecutionAgent,
    // CompilerFixAgent, EnvMeshAgent, AutoRepairAgent, ContextAgent).
    // Nodos que rutarían a un agente LLM quedan en "spec_needed"
    // hasta que exista .nervio/patches/{id}.json o se quite el flag.
    let llm_enabled = !matches!(
        env_or("GRAPH_LLM", "on").to_lowercase().as_str(),
        "off" | "0" | "false" | "no"
    );
    const DETERMINISTIC_AGENTS: &[&str] = &[
        "PatchAgent",
        "RepoInspectorAgent",
        "TestExecutionAgent",
        "CompilerFixAgent",
        "EnvMeshAgent",
        "AutoRepairAgent",
        "ContextAgent",
        "WiringAuditAgent",
    ];

    let key = sidecar_key().unwrap_or_default();
    if key.is_empty() && !dry_run {
        tracing::warn!("SIDECAR_API_KEY no encontrada — dispatch va a fallar auth");
    }

    let client = reqwest::Client::new();
    let mut state: DispatcherState = load_json(&state_path)
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default();

    tracing::info!(
        graph = %graph_path.display(),
        sidecar = %sidecar,
        interval_secs = interval.as_secs(),
        max_parallel,
        dry_run,
        "[GraphDispatcher] iniciado"
    );

    // ── Event-driven: consumer del bus `byebut:agent_events` ─────────
    // `agent.completed` resuelve nodos in-flight al instante (~ms) en
    // vez de esperar el próximo poll. Canal acotado con try_send: si se
    // llena se descarta el evento — el fallback HTTP cada `interval`
    // siempre reconcilia, así que ningún nodo se pierde.
    let (event_tx, mut event_rx) =
        tokio::sync::mpsc::channel::<(String, bool, Option<String>)>(256);
    let redis_url = std::env::var("REDIS_URL").unwrap_or_default();
    let event_driven = env_or("GRAPH_EVENT_DRIVEN", "1") != "0"
        && !redis_url.trim().is_empty();
    if event_driven {
        let hub = std::sync::Arc::new(rust_shared_modules::events::EventHub::new());
        {
            let tx = event_tx.clone();
            hub.subscribe(
                "agent.completed",
                std::sync::Arc::new(
                    move |ev: &rust_shared_modules::events::AgentEvent| {
                        if let (Some(tid), Some(ok)) = (ev.task_id.clone(), ev.success) {
                            let _ = tx.try_send((tid, ok, ev.agent_name.clone()));
                        }
                    },
                ),
            );
        }
        rust_shared_modules::events::spawn_redis_consumer(redis_url, hub);
        tracing::info!("[GraphDispatcher] event-driven ON: agent.completed vía Redis stream");
    }
    drop(event_tx);

    let mut last_graph_mtime: Option<std::time::SystemTime> = None;
    let mut fallback_ticks: u64 = 0;
    let fallback_every = interval.as_secs().max(1);
    let mut pending_events: Vec<(String, bool, Option<String>)> = Vec::new();

    loop {
        // Wake reactivo: evento del bus o tick de 1s (mtime/kill/fallback).
        tokio::select! {
            maybe = event_rx.recv() => {
                if let Some(ev) = maybe {
                    pending_events.push(ev);
                    while let Ok(ev) = event_rx.try_recv() {
                        pending_events.push(ev);
                    }
                }
            }
            _ = tokio::time::sleep(Duration::from_secs(1)) => {}
        }
        fallback_ticks += 1;

        // Kill switch de la médula (barato, en cada wake).
        if kill_halted(&root) {
            pending_events.clear(); // eventos durante halt se descartan
            tracing::warn!("kill switch activo — no se despacha");
            continue;
        }

        // ¿Cambió graph.json en disco? (nodos nuevos, edits externos)
        let mtime = std::fs::metadata(&graph_path)
            .and_then(|m| m.modified())
            .ok();
        let graph_dirty_disk = mtime != last_graph_mtime;
        last_graph_mtime = mtime;

        let fallback_due = fallback_ticks >= fallback_every;
        if fallback_due {
            fallback_ticks = 0;
        }

        // Resolver eventos → mismo formato que el poll HTTP.
        // (node_id, ok, detail). Los fallos fetchean el error real una vez.
        let mut resolved: Vec<(String, bool, String)> = Vec::new();
        let tid_to_node: HashMap<String, String> = state
            .inflight
            .iter()
            .map(|(n, i)| (i.task_id.clone(), n.clone()))
            .collect();
        for (tid, ok, agent) in pending_events.drain(..) {
            let Some(node_id) = tid_to_node.get(&tid) else {
                continue;
            };
            if ok {
                resolved.push((
                    node_id.clone(),
                    true,
                    format!("completed by {}", agent.as_deref().unwrap_or("?")),
                ));
            } else {
                // El evento no trae el error — un GET puntual lo busca.
                match get_task(&client, &sidecar, &key, &tid).await {
                    Ok(task) => {
                        let err = task
                            .pointer("/response/error")
                            .and_then(|e| e.as_str())
                            .unwrap_or("failed")
                            .to_string();
                        resolved.push((node_id.clone(), false, err));
                    }
                    Err(_) => resolved.push((
                        node_id.clone(),
                        false,
                        "agent event failed".to_string(),
                    )),
                }
            }
        }

        // Fallback: poll HTTP completo de in-flight (reconciliación —
        // eventos perdidos, sidecar restart → 404). Solo cada `interval`.
        if fallback_due {
            let inflight_ids: Vec<(String, String)> = state
                .inflight
                .iter()
                .map(|(n, i)| (n.clone(), i.task_id.clone()))
                .collect();
            for (node_id, task_id) in inflight_ids {
                if resolved.iter().any(|(n, _, _)| n == &node_id) {
                    continue; // un evento ya lo resolvió este wake
                }
                match get_task(&client, &sidecar, &key, &task_id).await {
                    Ok(task) => {
                        let status = task
                            .get("status")
                            .and_then(|s| s.as_str())
                            .unwrap_or("")
                            .to_string();
                        match status.as_str() {
                            "completed" => {
                                let agent = task
                                    .pointer("/response/agent_name")
                                    .and_then(|a| a.as_str())
                                    .unwrap_or("?");
                                resolved.push((node_id, true, format!("completed by {}", agent)));
                            }
                            "failed" => {
                                let err = task
                                    .pointer("/response/error")
                                    .and_then(|e| e.as_str())
                                    .unwrap_or("failed")
                                    .to_string();
                                resolved.push((node_id, false, err));
                            }
                            _ => {} // running/pending → sigue
                        }
                    }
                    Err(e) if e == "not_found" => {
                        // Sidecar reiniciado: la task en memoria murió.
                        resolved.push((node_id, false, "task_lost_sidecar_restart".to_string()));
                    }
                    Err(_) => {} // sidecar caído → reintenta próximo fallback
                }
            }
        }

        // Sin trabajo este wake: nada resuelto, graph igual, no fallback.
        if resolved.is_empty() && !graph_dirty_disk && !fallback_due {
            continue;
        }

        // 2) Aplicar resoluciones al graph + state.
        let mut graph_dirty = false;
        if !resolved.is_empty() {
            if let Some(mut graph) = load_json(&graph_path) {
                for (node_id, ok, detail) in &resolved {
                    if *ok {
                        set_node_status(
                            &mut graph,
                            node_id,
                            "done",
                            Some(&format!("graph_dispatcher: {}", detail)),
                        );
                        state.attempts_map.remove(node_id);
                    } else {
                        let attempts = state
                            .attempts_map
                            .get(node_id)
                            .copied()
                            .unwrap_or(0)
                            + 1;
                        state.attempts_map.insert(node_id.clone(), attempts);
                        let new_status = if attempts >= max_attempts {
                            "blocked"
                        } else {
                            "open"
                        };
                        set_node_status(
                            &mut graph,
                            node_id,
                            new_status,
                            Some(&format!("graph_dispatcher: fail#{} {}", attempts, detail)),
                        );
                        append_jsonl(
                            &log_path,
                            &json!({
                                "ts": chrono::Utc::now().to_rfc3339(),
                                "node": node_id,
                                "ok": false,
                                "attempts": attempts,
                                "detail": detail,
                            }),
                        );
                    }
                    state.inflight.remove(node_id);
                    graph_dirty = true;
                }
                if graph_dirty {
                    save_json_atomic(&graph_path, &graph);
                }
            }
            save_json_atomic(&state_path, &json!(state));
        }

        // 3) Despachar nuevos nodos listos.
        let Some(mut graph) = load_json(&graph_path) else {
            continue; // sin graph → próximo wake reactivo
        };

        // Reconciliación: nodos "doing" sin task in-flight (state perdido
        // o sidecar reiniciado) vuelven a "open" — si no quedan huérfanos.
        {
            let mut orphaned = false;
            if let Some(nodes) = graph.get_mut("nodes").and_then(|n| n.as_array_mut()) {
                for n in nodes.iter_mut() {
                    let id = n.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let is_doing = n.get("status").and_then(|s| s.as_str()) == Some("doing");
                    if is_doing && !state.inflight.contains_key(id) {
                        if let Some(obj) = n.as_object_mut() {
                            obj.insert("status".to_string(), json!("open"));
                            obj.insert("updated".to_string(), json!(chrono::Utc::now().to_rfc3339()));
                            orphaned = true;
                        }
                    }
                }
            }
            if orphaned {
                save_json_atomic(&graph_path, &graph);
                tracing::warn!("[GraphDispatcher] nodos doing huérfanos reseteados a open");
            }
        }

        let statuses = node_statuses(&graph);
        let slots = max_parallel.saturating_sub(state.inflight.len());
        let open_ready = nodes_open_ready(&graph, &statuses, &state);
        tracing::debug!(
            slots,
            inflight = state.inflight.len(),
            open_ready,
            "[GraphDispatcher] tick"
        );
        if slots == 0 {
            continue; // sin slots → eventos/mtime/fallback despiertan
        }

        let empty: Vec<Value> = Vec::new();
        let nodes = graph
            .get("nodes")
            .and_then(|n| n.as_array())
            .cloned()
            .unwrap_or(empty);

        let mut dispatched = 0usize;
        for node in nodes.iter() {
            if dispatched >= slots {
                break;
            }
            let Some(node_id) = node.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            // Acepta "open" y "spec_needed" (nodos que esperan un patch
            // spec en .nervio/patches/ — el fast-path de arriba sigue
            // aplicándolos cuando aparezca el archivo).
            if !matches!(
                node.get("status").and_then(|s| s.as_str()),
                Some("open") | Some("spec_needed")
            ) {
                continue;
            }
            if state.inflight.contains_key(node_id) {
                continue;
            }
            if !deps_satisfied(node, &statuses) {
                continue;
            }

            let title = node
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("graph task")
                .to_string();
            let hay = format!(
                "{} {}",
                title.to_lowercase(),
                node.get("note")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_lowercase()
            );
            let (agent_name, task_type, needs_cap) = route_agent(node);
            let owner = node
                .get("owner")
                .and_then(|v| v.as_str())
                .unwrap_or("swarm")
                .to_string();
            let paths = node_paths(node);
            // No re-despachar nodos que ya agotaron reintentos.
            if state
                .attempts_map
                .get(node_id)
                .copied()
                .unwrap_or(0)
                >= max_attempts
            {
                continue;
            }

            // Fast path determinista (tier 0): "patches" en el nodo o en
            // .nervio/patches/{node_id}.json → PatchAgent síncrono —
            // search/replace atómico, sin LLM. Milisegundos vs ~1h de
            // regeneración completa con el modelo 7B. Uso: fixes
            // conocidos/mecánicos (bypasses, renombres, flags). El
            // codegen completo queda para archivos nuevos o reescrituras
            // amplias. Cualquier agente puede escribir el spec JSON en
            // .nervio/patches/ sin tocar graph.json.
            let patches_owned: Option<Vec<Value>> = node
                .get("patches")
                .and_then(|p| p.as_array())
                .cloned()
                .or_else(|| {
                    load_json(&root.join(format!(".nervio/patches/{node_id}.json")))
                        .and_then(|p| {
                            p.get("patches")
                                .and_then(|a| a.as_array())
                                .cloned()
                        })
                });
            if let Some(patches) = patches_owned.filter(|p| !p.is_empty()) {
                    if dry_run {
                        tracing::info!(node = %node_id, patches = patches.len(), "[dry-run] patch determinista");
                        dispatched += 1;
                        continue;
                    }
                    let mut failures: Vec<String> = Vec::new();
                    for patch in patches {
                        let file_path = patch
                            .get("file_path")
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let edits = patch.get("edits").cloned().unwrap_or_else(|| json!([]));
                        let empty_edits = edits
                            .as_array()
                            .map(|a| a.is_empty())
                            .unwrap_or(true);
                        if file_path.is_empty() || empty_edits {
                            failures.push(format!("{file_path}: patch sin file_path o edits vacíos"));
                            continue;
                        }
                        let body = json!({
                            "agent_name": "PatchAgent",
                            "task_type": "code_patch",
                            "parameters": {
                                "file_path": file_path,
                                "edits": edits,
                                "nervio_task": node_id,
                            },
                            "background": false,
                        });
                        match post_execute(&client, &sidecar, &key, body).await {
                            Ok(resp) => {
                                let ok = resp
                                    .get("success")
                                    .and_then(|v| v.as_bool())
                                    .unwrap_or(false);
                                if ok {
                                    append_jsonl(&log_path, &json!({
                                        "ts": chrono::Utc::now().to_rfc3339(),
                                        "node": node_id,
                                        "agent": "PatchAgent",
                                        "file_path": file_path,
                                        "ok": true,
                                    }));
                                } else {
                                    let err = resp
                                        .get("error")
                                        .and_then(|v| v.as_str())
                                        .or_else(|| {
                                            resp.pointer("/result/error")
                                                .and_then(|v| v.as_str())
                                        })
                                        .unwrap_or("patch_failed")
                                        .to_string();
                                    failures.push(format!("{file_path}: {err}"));
                                }
                            }
                            Err(e) => failures.push(format!("{file_path}: dispatch {e}")),
                        }
                    }
                    if failures.is_empty() {
                        set_node_status(
                            &mut graph,
                            node_id,
                            "done",
                            Some("graph_dispatcher: patch determinista aplicado (sin LLM)"),
                        );
                        state.attempts_map.remove(node_id);
                        tracing::info!(node = %node_id, "[GraphDispatcher] patch aplicado → done");
                    } else {
                        let attempts = state
                            .attempts_map
                            .get(node_id)
                            .copied()
                            .unwrap_or(0)
                            + 1;
                        state.attempts_map.insert(node_id.to_string(), attempts);
                        let new_status = if attempts >= max_attempts {
                            "blocked"
                        } else {
                            "open"
                        };
                        let detail = failures.join(" | ");
                        set_node_status(
                            &mut graph,
                            node_id,
                            new_status,
                            Some(&format!("graph_dispatcher: patch fail#{} {}", attempts, detail)),
                        );
                        append_jsonl(&log_path, &json!({
                            "ts": chrono::Utc::now().to_rfc3339(),
                            "node": node_id,
                            "ok": false,
                            "attempts": attempts,
                            "detail": detail,
                        }));
                        tracing::warn!(node = %node_id, attempts, "[GraphDispatcher] patch falló");
                    }
                    dispatched += 1; // dispara save de graph+state abajo
                    continue;
            }

            // Modo determinista (GRAPH_LLM=off): si el routing eligió un
            // agente que usa LLM, el nodo pasa a "spec_needed" — queda
            // visible y desbloqueable solo con .nervio/patches/{id}.json.
            // Los agentes deterministas (whitelist) despachan igual.
            if !llm_enabled && !DETERMINISTIC_AGENTS.contains(&agent_name) {
                if node.get("status").and_then(|s| s.as_str()) == Some("open") {
                    set_node_status(
                        &mut graph,
                        node_id,
                        "spec_needed",
                        Some("graph_dispatcher: GRAPH_LLM=off — crear .nervio/patches/<id>.json o habilitar LLM"),
                    );
                    dispatched += 1;
                }
                continue;
            }

            let task_text = format!(
                "[graph:{}] {} — spec completa en docs/ROADMAP_PRODUCCION_2026-11-23.md",
                node_id, title
            );

            // CodeGenerationAgent tiene schema estricto (deny_unknown_fields):
            // solo acepta {instruction, allowed_files[{path,mode}], language?,
            // natural_language?}. Si el nodo no declara archivos concretos
            // no se puede codegen — cae a PlanningAgent (produce spec).
            let (agent_name, task_type, needs_cap) = if needs_cap {
                let root = repo_root();
                let mut allowed: Vec<Value> = Vec::new();
                for p in &paths {
                    let rel = p.trim_end_matches('/');
                    if rel.is_empty() {
                        continue;
                    }
                    let abs = root.join(rel);
                    // Directorio existente o nombre sin extensión real
                    // (ej. ".github", "device-agent") → no es target.
                    let base = rel.rsplit('/').next().unwrap_or(rel);
                    let looks_like_file = base
                        .trim_start_matches('.')
                        .rsplit_once('.')
                        .map(|(_, ext)| !ext.is_empty() && ext.len() <= 10)
                        .unwrap_or(false);
                    if abs.is_dir() || (!abs.exists() && !looks_like_file) {
                        continue;
                    }
                    let mode = if abs.is_file() { "Overwrite" } else { "Create" };
                    allowed.push(json!({"path": rel, "mode": mode}));
                }
                if allowed.is_empty() {
                    ("PlanningAgent", "plan", false)
                } else {
                    let instruction = format!(
                        "{}\n\nArchivos autorizados (allowed_files): {:?}\n\
                         Lee cada archivo existente antes de editar (modo Overwrite inyecta\n\
                         su contenido en tu contexto). Responde SOLO con el JSON de archivos\n\
                         (path + content por archivo) que el contrato espera.\n\
                         done_when del nodo: {}",
                        task_text,
                        allowed,
                        node.get("done_when")
                            .and_then(|d| d.as_array())
                            .map(|a| a.iter().filter_map(|v| v.as_str()).collect::<Vec<_>>().join("; "))
                            .unwrap_or_default()
                    );
                    let parameters = json!({
                        "instruction": instruction,
                        "allowed_files": allowed,
                        "natural_language": "es",
                    });
                    // OJO: no mandar "repo" top-level — el sidecar lo
                    // mergea dentro de parameters y el schema estricto de
                    // CodeGenerationAgent (deny_unknown_fields) lo rechaza.
                    let body = json!({
                        "agent_name": agent_name,
                        "task_type": task_type,
                        "parameters": parameters,
                        "background": true,
                        "required_capability": "local_code_generation",
                    });
                    // Despacho directo para codegen (schema distinto).
                    if dry_run {
                        tracing::info!(node = %node_id, agent = agent_name, "[dry-run] codegen dispatch");
                        dispatched += 1;
                        continue;
                    }
                    match post_execute(&client, &sidecar, &key, body).await {
                        Ok(resp) => {
                            let tid = resp.get("task_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                            if tid.is_empty() {
                                tracing::warn!(node = %node_id, resp = %resp, "dispatch sin task_id");
                                continue;
                            }
                            set_node_status(&mut graph, node_id, "doing",
                                Some(&format!("graph_dispatcher → {} ({})", agent_name, tid)));
                            state.inflight.insert(node_id.to_string(), Inflight {
                                task_id: tid.clone(),
                                dispatched_at: chrono::Utc::now().to_rfc3339(),
                            });
                            append_jsonl(&log_path, &json!({
                                "ts": chrono::Utc::now().to_rfc3339(),
                                "node": node_id, "agent": agent_name, "task_id": tid, "owner": owner,
                            }));
                            tracing::info!(node = %node_id, agent = agent_name, task_id = %tid, "[GraphDispatcher] dispatched codegen");
                            dispatched += 1;
                        }
                        Err(e) => tracing::warn!(node = %node_id, error = %e, "dispatch codegen falló"),
                    }
                    continue;
                }
            } else {
                (agent_name, task_type, needs_cap)
            };

            let mut parameters = json!({
                "paths": paths,
                "nervio_cell": owner,
                "nervio_task": node_id,
                "repo": "byebut-remix",
            });
            // RepoInspectorAgent exige parameters.pattern — derivarlo de
            // las Keywords del título para que el grep sea quirúrgico.
            if agent_name == "RepoInspectorAgent" {
                let pattern = if hay.contains("secret") || hay.contains("credencial")
                    || hay.contains("env")
                {
                    "API_KEY|SECRET|TOKEN|PASSWORD|PRIVATE|APP_USR"
                } else if hay.contains("claim") || hay.contains("legal")
                    || hay.contains("gdpr") || hay.contains("coppa")
                    || hay.contains("compliance")
                {
                    "GDPR|HIPAA|COPPA|compliance|certified|certification"
                } else if hay.contains("tabla") || hay.contains("fantasma")
                    || hay.contains("from(")
                {
                    "\\.from\\(['\"]"
                } else {
                    "TODO|FIXME|HACK"
                };
                parameters["pattern"] = json!(pattern);
            }
            let mut body = json!({
                "agent_name": agent_name,
                "task_type": task_type,
                "task": task_text,
                "parameters": parameters,
                "repo": "byebut-remix",
                "background": true,
            });
            if needs_cap {
                body["required_capability"] = json!("local_code_generation");
            }

            if dry_run {
                tracing::info!(node = %node_id, agent = agent_name, task_type, "[dry-run] skip dispatch");
                dispatched += 1;
                continue;
            }

            match post_execute(&client, &sidecar, &key, body).await {
                Ok(resp) => {
                    let task_id = resp
                        .get("task_id")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    if task_id.is_empty() {
                        tracing::warn!(node = %node_id, resp = %resp, "dispatch sin task_id");
                        continue;
                    }
                    // Marcar doing en graph.
                    set_node_status(
                        &mut graph,
                        node_id,
                        "doing",
                        Some(&format!("graph_dispatcher → {} ({})", agent_name, task_id)),
                    );
                    state.inflight.insert(
                        node_id.to_string(),
                        Inflight {
                            task_id,
                            dispatched_at: chrono::Utc::now().to_rfc3339(),
                        },
                    );
                    append_jsonl(
                        &log_path,
                        &json!({
                            "ts": chrono::Utc::now().to_rfc3339(),
                            "node": node_id,
                            "agent": agent_name,
                            "task_type": task_type,
                            "task_id": state.inflight[node_id].task_id,
                            "owner": owner,
                        }),
                    );
                    tracing::info!(
                        node = %node_id,
                        agent = agent_name,
                        task_id = %state.inflight[node_id].task_id,
                        "[GraphDispatcher] dispatched"
                    );
                    dispatched += 1;
                }
                Err(e) => {
                    tracing::warn!(node = %node_id, error = %e, "dispatch falló");
                    // No marcar: reintenta próximo tick.
                }
            }
        }

        if dispatched > 0 {
            save_json_atomic(&graph_path, &graph);
            save_json_atomic(&state_path, &json!(state));
        }
        // Sin sleep acá: el select del tope del loop despierta por
        // evento del bus, cambio de mtime o tick de 1s.
    }
}
