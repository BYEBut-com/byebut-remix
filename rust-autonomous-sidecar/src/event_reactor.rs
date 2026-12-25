//! Event reactor — cierra el ciclo chat→evento→acción.
//!
//! El event spine (`byebut:agent_events`) ya transporta eventos del
//! pipeline SCRIBE (capture/verify/distill/spec_harvest vía event_bus.mjs).
//! Este módulo los CONSUME y reacciona — sin intermediarios:
//!
//! - `spec.candidate` → backlog en memoria (review queue) + auto-dispatch
//!   opcional a `PlanningAgent` (`BYEBUT_SPEC_AUTODISPATCH=on`, default OFF).
//! - `session.turn_verified` con `success=false` → racha de fallos por
//!   sesión; al superar `BYEBUT_STRUGGLE_THRESHOLD` (default 3) en la
//!   ventana `BYEBUT_STRUGGLE_WINDOW_SECS` (default 3600) emite
//!   `session.struggling` al stream — visible para ObservabilityAgent,
//!   stats y cualquier consumidor del bus. Cooldown por sesión:
//!   `BYEBUT_STRUGGLE_COOLDOWN_SECS` (default 1800).
//!
//! Todo es best-effort: los handlers del EventHub deben ser baratos —
//! el dispatch HTTP se hace en `tokio::spawn` y nunca bloquea el bus.

use rust_shared_modules::events::{self, AgentEvent};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Arc, Mutex, OnceLock};

const SPEC_BACKLOG_CAP: usize = 200;
const STRUGGLE_LIST_CAP: usize = 50;

#[derive(Default)]
struct ReactorState {
    /// candidate_id ya visto (backlog + dispatch son one-shot por id).
    spec_seen: HashSet<String>,
    spec_order: VecDeque<String>,
    spec_backlog: HashMap<String, Value>,
    /// session_id → (timestamp epoch secs, was_successful) de turnos
    /// verificados dentro de la ventana deslizante.
    struggle_fails: HashMap<String, VecDeque<(i64, bool)>>,
    /// session_id → último epoch en que se emitió session.struggling.
    struggle_emitted: HashMap<String, i64>,
    /// session.struggling emitidos recientemente (para el endpoint).
    struggling: VecDeque<Value>,
    /// uptime healing: service_name → epoch del último restart despachado
    /// (cooldown — un servicio caído no se reinicia en loop).
    heal_last: HashMap<String, i64>,
    /// Último `debt.scan_completed` recibido (DebtTrackerAgent/DIANA) —
    /// expuesto en snapshot() para que Node-side (chat-hub, dashboards,
    /// debt-triage) lea el estado de deuda sin ejecutar un scan nuevo.
    debt_scan_latest: Option<Value>,
}


static STATE: OnceLock<Mutex<ReactorState>> = OnceLock::new();

fn state() -> &'static Mutex<ReactorState> {
    STATE.get_or_init(|| Mutex::new(ReactorState::default()))
}

fn env_u64(name: &str, default: u64) -> u64 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(default)
}

fn env_on(name: &str) -> bool {
    std::env::var(name)
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "on" | "1" | "true" | "yes"))
        .unwrap_or(false)
}

fn self_url() -> String {
    if let Ok(url) = std::env::var("SELF_URL") {
        return url.trim_end_matches('/').to_string();
    }
    let port = std::env::var("RUST_AUTONOMOUS_SIDECAR_PORT")
        .ok()
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(8084);
    format!("http://127.0.0.1:{}", port)
}

// ─── spec.candidate ────────────────────────────────────────────────────

fn on_spec_candidate(event: &AgentEvent) {
    let payload = event.payload.clone();
    let candidate_id = payload
        .get("candidate_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if candidate_id.is_empty() {
        return;
    }

    let mut st = state().lock().unwrap_or_else(|e| e.into_inner());
    if !st.spec_seen.insert(candidate_id.clone()) {
        return; // duplicado (dispatch local + relectura del stream)
    }
    let record = json!({
        "candidate_id": candidate_id,
        "session_id": payload.get("session_id"),
        "goal": payload.get("goal"),
        "tool_calls": payload.get("tool_calls"),
        "files_touched": payload.get("files_touched"),
        "status": "candidate",
        "received_at": event.timestamp,
    });
    st.spec_backlog.insert(candidate_id.clone(), record);
    st.spec_order.push_back(candidate_id.clone());
    while st.spec_order.len() > SPEC_BACKLOG_CAP {
        if let Some(old) = st.spec_order.pop_front() {
            st.spec_backlog.remove(&old);
        }
    }
    drop(st);

    if env_on("BYEBUT_SPEC_AUTODISPATCH") {
        dispatch_planning(&candidate_id, &payload);
    }
}

/// Self-call fire-and-forget a PlanningAgent — mismo patrón que
/// ObservabilityAgent::auto_dispatch (nunca bloquea el handler).
fn dispatch_planning(candidate_id: &str, payload: &Value) {
    let goal = payload
        .get("goal")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if goal.is_empty() {
        return;
    }
    let url = format!("{}/api/v1/subagents/execute", self_url());
    let key = std::env::var("SIDECAR_API_KEY").unwrap_or_default();
    // AgentCredential del reactor interno (gate agent_vc, scope
    // subagents:execute). Fallback a la credencial genérica dev-tooling.
    let vc = std::env::var("BYEBUT_AGENT_VC_INTERNAL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("BYEBUT_AGENT_VC")
                .ok()
                .filter(|v| !v.trim().is_empty())
        });
    let cid = candidate_id.to_string();
    tokio::spawn(async move {
        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
        {
            Ok(c) => c,
            Err(_) => return,
        };
        let mut req = client.post(&url).json(&json!({
            "task_type": "planning",
            "agent_name": "PlanningAgent",
            "parameters": {
                "goal": goal,
                "source": "event_reactor",
                "candidate_id": cid,
            },
        }));
        if !key.is_empty() {
            req = req.header("X-Sidecar-Key", key);
        }
        if let Some(vc) = vc {
            req = req.header("x-agent-vc", vc.trim());
        }
        let _ = req.send().await;
    });
}

// ─── session.turn_verified ─────────────────────────────────────────────

fn on_turn_verified(event: &AgentEvent) {
    let payload = &event.payload;
    let was_successful = payload
        .get("was_successful")
        .and_then(|v| v.as_bool())
        .unwrap_or(true);
    let session_id = payload
        .get("session_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if session_id.is_empty() {
        return;
    }

    let now = chrono::Utc::now().timestamp();
    let window = env_u64("BYEBUT_STRUGGLE_WINDOW_SECS", 3600) as i64;
    let threshold = env_u64("BYEBUT_STRUGGLE_THRESHOLD", 3) as usize;
    let cooldown = env_u64("BYEBUT_STRUGGLE_COOLDOWN_SECS", 1800) as i64;

    let mut emit: Option<Value> = None;
    {
        let mut st = state().lock().unwrap_or_else(|e| e.into_inner());
        let fails = st
            .struggle_fails
            .entry(session_id.clone())
            .or_default();
        fails.push_back((now, !was_successful));
        while fails.front().map(|(t, _)| now - *t > window).unwrap_or(false) {
            fails.pop_front();
        }
        let fail_count = fails.iter().filter(|(_, f)| *f).count();
        let last_emit = st.struggle_emitted.get(&session_id).copied().unwrap_or(0);
        if !was_successful && fail_count >= threshold && now - last_emit >= cooldown {
            st.struggle_emitted.insert(session_id.clone(), now);
            emit = Some(json!({
                "session_id": session_id,
                "failures_in_window": fail_count,
                "window_secs": window,
                "last_basis": payload.get("basis"),
                "detected_at": chrono::Utc::now().to_rfc3339(),
            }));
            st.struggling.push_back(emit.clone().unwrap());
            while st.struggling.len() > STRUGGLE_LIST_CAP {
                st.struggling.pop_front();
            }
        }
    }

    if let Some(detail) = emit {
        publish_struggling(&detail);
    }
}

/// Publica `session.struggling` al stream — fire-and-forget, vuelve por el
/// consumer como cualquier otro evento (stats + futuros suscriptores).
fn publish_struggling(detail: &Value) {
    let sid = detail
        .get("session_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let event = AgentEvent {
        event: "session.struggling".to_string(),
        source: "event-reactor".to_string(),
        task_id: Some(format!("session:{}", sid)),
        agent_name: None,
        task_type: Some("devin_session".to_string()),
        success: Some(false),
        execution_time_ms: None,
        wall_time_ms: None,
        // Hereda el repo del evento origen si lo trae (namespacing
        // multi-repo); None → "unscoped" en stats.
        repo: detail
            .get("repo")
            .and_then(|v| v.as_str())
            .map(String::from),
        payload: detail.clone(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    if let Ok(redis_url) = std::env::var("REDIS_URL") {
        if !redis_url.trim().is_empty() {
            let url = redis_url;
            tokio::spawn(async move {
                let _ = tokio::time::timeout(
                    std::time::Duration::from_secs(5),
                    events::publish(&url, &event),
                )
                .await;
            });
        }
    }
}

// ─── debt.scan_completed ───────────────────────────────────────────────
//
// DebtTrackerAgent (DIANA) publica el resumen de cada scan. El reactor lo
// retiene en memoria y lo expone en snapshot() — NO reacciona con dispatch
// porque la delegación ya existe: debt-triage.mjs encola hallazgos
// HIGH/CRITICAL a PlanningAgent con dedup propio. Si en el futuro se
// quiere reacción event-driven, acá va el hook (patrón dispatch_planning).

fn on_debt_scan_completed(event: &AgentEvent) {
    let mut st = state().lock().unwrap_or_else(|e| e.into_inner());
    st.debt_scan_latest = Some(json!({
        "received_at": event.timestamp,
        "task_id": event.task_id,
        "success": event.success,
        "execution_time_ms": event.execution_time_ms,
        "payload": event.payload,
    }));
}

/// Snapshot para `GET /api/v1/subagents/event-reactor`.
pub fn snapshot() -> Value {
    let st = state().lock().unwrap_or_else(|e| e.into_inner());
    let backlog: Vec<Value> = st.spec_order.iter().rev().filter_map(|id| st.spec_backlog.get(id).cloned()).collect();
    json!({
        "spec_backlog": backlog,
        "spec_backlog_size": backlog.len(),
        "struggling_sessions": st.struggling.iter().rev().cloned().collect::<Vec<_>>(),
        "debt_scan_latest": st.debt_scan_latest,
        "config": {
            "spec_autodispatch": env_on("BYEBUT_SPEC_AUTODISPATCH"),
            "struggle_threshold": env_u64("BYEBUT_STRUGGLE_THRESHOLD", 3),
            "struggle_window_secs": env_u64("BYEBUT_STRUGGLE_WINDOW_SECS", 3600),
        },
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

// ─── uptime.check → auto-healing ───────────────────────────────────────
//
// Cierra el TODO de main.rs (`subscribe_uptime_healing`): el UptimeSentry
// publica `uptime.check` con `down_services[]`; por cada servicio caído
// se despacha `AutoRepairAgent` en mode `restart_service` (pm2 restart),
// con cooldown por servicio para no reiniciar en loop. Gate:
// `BYEBUT_UPTIME_HEALING` (default on), cooldown
// `BYEBUT_UPTIME_HEAL_COOLDOWN_SECS` (default 900).

/// Nombre de probe del sentry → nombre(s) pm2. El sidecar autónomo es
/// blue-green: hay que reiniciar los DOS slots (el activo y el standby).
fn pm2_names(service: &str) -> Vec<String> {
    match service {
        "express" => vec!["byebut-api".to_string()],
        "landing-next" => vec!["byebut-landing".to_string()],
        "byebut-sidecar" => vec!["byebut-sidecar".to_string()],
        "rust-sidecar-core" => vec!["byebut-sidecar-core".to_string()],
        "rust-media-sidecar" => vec!["byebut-media-sidecar".to_string()],
        "rust-autonomous-sidecar" => vec![
            "byebut-autonomous-sidecar".to_string(),
            "byebut-autonomous-sidecar-green".to_string(),
        ],
        "ws-server" => vec!["byebut-ws-server".to_string()],
        "rust-prediction-sidecar" => vec!["byebut-prediction-sidecar".to_string()],
        "rust-game-dev-sidecar" => vec!["byebut-game-dev-sidecar".to_string()],
        "rust-llm-sidecar" => vec!["byebut-llm-sidecar".to_string()],
        other => vec![other.to_string()],
    }
}

fn on_uptime_check(event: &AgentEvent) {
    if !env_on("BYEBUT_UPTIME_HEALING") {
        return;
    }
    let payload = &event.payload;
    let down = payload.get("down").and_then(|v| v.as_u64()).unwrap_or(0);
    if down == 0 {
        return;
    }
    let services: Vec<String> = payload
        .get("down_services")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    if services.is_empty() {
        return; // eventos viejos sin detalle — no adivinar qué caer
    }

    let now = chrono::Utc::now().timestamp();
    let cooldown = env_u64("BYEBUT_UPTIME_HEAL_COOLDOWN_SECS", 900) as i64;
    let mut st = state().lock().unwrap_or_else(|e| e.into_inner());
    for svc in services {
        let last = st.heal_last.get(&svc).copied().unwrap_or(0);
        if now - last < cooldown {
            continue;
        }
        st.heal_last.insert(svc.clone(), now);
        drop(st);
        dispatch_repair(&svc);
        st = state().lock().unwrap_or_else(|e| e.into_inner());
    }
}

/// Self-call fire-and-forget a AutoRepairAgent restart_service — mismo
/// patrón que dispatch_planning (nunca bloquea el handler del bus).
fn dispatch_repair(service: &str) {
    let names = pm2_names(service);
    if names.is_empty() {
        return;
    }
    let service_name = names.join(" ");
    let url = format!("{}/api/v1/subagents/execute", self_url());
    let key = std::env::var("SIDECAR_API_KEY").unwrap_or_default();
    let vc = std::env::var("BYEBUT_AGENT_VC_INTERNAL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("BYEBUT_AGENT_VC")
                .ok()
                .filter(|v| !v.trim().is_empty())
        });
    let svc = service.to_string();
    tokio::spawn(async move {
        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
        {
            Ok(c) => c,
            Err(_) => return,
        };
        let mut req = client.post(&url).json(&json!({
            "task_type": "repair",
            "agent_name": "AutoRepairAgent",
            "parameters": {
                "mode": "restart_service",
                "service_name": service_name,
                "source": "uptime_healing",
                "uptime_service": svc,
            },
        }));
        if !key.is_empty() {
            req = req.header("X-Sidecar-Key", key);
        }
        if let Some(vc) = vc {
            req = req.header("x-agent-vc", vc.trim());
        }
        let _ = req.send().await;
    });
}

/// Registra los suscriptores en el hub global. Llamar una vez desde main
/// después de `event_hub::init()`.
pub fn init() {
    let events = crate::event_hub::init();
    events.hub.subscribe(
        "spec.candidate",
        Arc::new(on_spec_candidate),
    );
    events.hub.subscribe(
        "session.turn_verified",
        Arc::new(on_turn_verified),
    );
    events.hub.subscribe(
        "uptime.check",
        Arc::new(on_uptime_check),
    );
    events.hub.subscribe(
        "debt.scan_completed",
        Arc::new(on_debt_scan_completed),
    );
    tracing::info!("event reactor: suscrito a spec.candidate + session.turn_verified + uptime.check + debt.scan_completed");
}
