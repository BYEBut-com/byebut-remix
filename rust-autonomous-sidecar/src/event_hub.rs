//! Runtime del event bus en rust-autonomous-sidecar.
//!
//! Antes de este módulo el backbone era solo `publish_agent_event` en
//! `main.rs`: XADD a `byebut:agent_events` sin consumidor — write-only,
//! igual que las alertas de Prometheus. Acá se cierra el loop:
//!
//! - [`init`] crea el hub global (OnceLock), registra el subscriber de
//!   stats y levanta el consumer XREAD si `REDIS_URL` está definido.
//! - [`publish_agent_completed`] publica `agent.completed` al stream Y
//!   despacha al hub local — los stats se actualizan aunque Redis esté
//!   caído o no configurado.
//! - [`stats_snapshot`] alimenta `GET /api/v1/subagents/events` y al
//!   ObservabilityAgent (sección `agent_events` de su reporte).
//!
//! Config:
//! - `REDIS_URL` — requerido para el stream Redis (sin él: solo hub local).
//! - `BYEBUT_EVENTS_STREAM` — nombre del stream (default `byebut:agent_events`).
//! - `BYEBUT_EVENTS_CONSUMER` — "off" desactiva el consumer XREAD.
//! - `BYEBUT_EVENTS_FROM` — "$" (solo nuevos, default) | "0" (replay) | ID.

use rust_shared_modules::events::{self, AgentEvent, EventHub};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Arc, OnceLock, RwLock};

const RECENT_EVENTS_CAP: usize = 100;
const TOP_AGENTS_CAP: usize = 10;
/// Ventana de dedup: un mismo evento llega dos veces al hub — una por el
/// dispatch local del publish y otra cuando el consumer XREAD lo relee
/// del stream. La clave natural (event+ids+timestamp) es idéntica en ambas
/// copias porque el timestamp viaja serializado en el evento.
const DEDUP_CAP: usize = 1_000;

#[derive(Default)]
struct AgentStats {
    executions: u64,
    successes: u64,
    failures: u64,
    total_ms: u64,
    last_ts: String,
}

#[derive(Default)]
struct EventStats {
    total: u64,
    by_event: HashMap<String, u64>,
    agents: HashMap<String, AgentStats>,
    recent: VecDeque<AgentEvent>,
    /// Claves de dedup recientes (FIFO). Ver DEDUP_CAP.
    seen: HashSet<String>,
    seen_order: VecDeque<String>,
}

impl EventStats {
    fn dedup_key(event: &AgentEvent) -> String {
        format!(
            "{}|{}|{}|{}|{}",
            event.event,
            event.task_id.as_deref().unwrap_or(""),
            event.agent_name.as_deref().unwrap_or(""),
            event.task_type.as_deref().unwrap_or(""),
            event.timestamp
        )
    }

    fn record(&mut self, event: &AgentEvent) {
        let key = Self::dedup_key(event);
        if !self.seen.insert(key.clone()) {
            return; // duplicado: dispatch local + relectura del stream
        }
        self.seen_order.push_back(key);
        while self.seen_order.len() > DEDUP_CAP {
            if let Some(old) = self.seen_order.pop_front() {
                self.seen.remove(&old);
            }
        }
        self.total += 1;
        *self.by_event.entry(event.event.clone()).or_insert(0) += 1;
        if let Some(agent) = &event.agent_name {
            let stats = self.agents.entry(agent.clone()).or_default();
            stats.executions += 1;
            stats.total_ms += event.execution_time_ms.unwrap_or(0);
            stats.last_ts = event.timestamp.clone();
            match event.success {
                Some(true) => stats.successes += 1,
                Some(false) => stats.failures += 1,
                None => {}
            }
        }
        self.recent.push_back(event.clone());
        while self.recent.len() > RECENT_EVENTS_CAP {
            self.recent.pop_front();
        }
    }
}

/// Hub global del sidecar: dispatcher in-process + stats agregadas.
/// `stats` es Arc porque el subscriber de eventos y los snapshots
/// comparten el mismo estado.
pub struct SidecarEvents {
    pub hub: Arc<EventHub>,
    stats: Arc<RwLock<EventStats>>,
}

static EVENTS: OnceLock<Arc<SidecarEvents>> = OnceLock::new();

/// Inicializa el bus: hub + subscriber de stats + consumer Redis.
/// Idempotente — seguro llamar desde main y desde tests/bins.
pub fn init() -> Arc<SidecarEvents> {
    EVENTS
        .get_or_init(|| {
            let hub = Arc::new(EventHub::new());
            let stats = Arc::new(RwLock::new(EventStats::default()));

            // Subscriber de stats: recibe TODO evento (local + remoto).
            {
                let stats_clone = Arc::clone(&stats);
                hub.subscribe("*", Arc::new(move |event| {
                    // into_inner: un panic ajeno no debe envenenar las stats.
                    let mut s = stats_clone.write().unwrap_or_else(|e| e.into_inner());
                    s.record(event);
                }));
            }

            // Consumer Redis: XREAD BLOCK → dispatch al hub (eventos de
            // otros procesos también alimentan los stats).
            if let Ok(redis_url) = std::env::var("REDIS_URL") {
                if !redis_url.trim().is_empty() {
                    events::spawn_redis_consumer(redis_url.clone(), Arc::clone(&hub));
                    tracing::info!(
                        "event bus: consumer XREAD activo en stream '{}' (REDIS_URL set)",
                        events::stream_name()
                    );
                }
            } else {
                tracing::info!("event bus: sin REDIS_URL — solo dispatch local (sin stream)");
            }

            Arc::new(SidecarEvents { hub, stats })
        })
        .clone()
}

/// Publica `agent.completed`: dispatch local inmediato + XADD al stream
/// (fire-and-forget, timeout 5s — Redis nunca bloquea la ejecución).
pub fn publish_agent_completed(
    task_id: &str,
    agent_name: &str,
    task_type: &str,
    success: bool,
    execution_time_ms: u64,
) {
    let events = init();
    let event = AgentEvent::agent_completed(
        "rust-autonomous-sidecar",
        task_id,
        agent_name,
        task_type,
        success,
        execution_time_ms,
    );
    // Dispatch local primero: los stats reflejan la ejecución aunque el
    // XADD falle o Redis no esté configurado.
    events.hub.dispatch(&event);

    if let Ok(redis_url) = std::env::var("REDIS_URL") {
        if !redis_url.trim().is_empty() {
            let url = redis_url;
            tokio::spawn(async move {
                match tokio::time::timeout(
                    std::time::Duration::from_secs(5),
                    events::publish(&url, &event),
                )
                .await
                {
                    Ok(Ok(_)) => {}
                    Ok(Err(e)) => {
                        tracing::debug!("event bus: XADD failed (non-blocking): {}", e)
                    }
                    Err(_) => {
                        tracing::debug!("event bus: XADD timeout 5s (non-blocking)")
                    }
                }
            });
        }
    }
}

/// Snapshot de capacidad por agente — una fila por agente con métricas
/// reales acumuladas del bus: ejecuciones, éxitos, fallos, tasa de éxito,
/// latencia promedio y `capacity_pct` (éxito% sobre ejecuciones con
/// resultado conocido; `null` si el agente nunca corrió — no inventamos
/// capacidad para agentes sin datos).
pub fn capacity_snapshot() -> Value {
    let events = init();
    let stats = events.stats.read().unwrap_or_else(|e| e.into_inner());

    let mut agents: Vec<Value> = stats
        .agents
        .iter()
        .map(|(name, s)| {
            let decided = s.successes + s.failures;
            let success_rate = if decided > 0 {
                Some(s.successes as f64 / decided as f64)
            } else {
                None
            };
            json!({
                "agent": name,
                "executions": s.executions,
                "successes": s.successes,
                "failures": s.failures,
                "undecided": s.executions.saturating_sub(decided),
                "success_rate": success_rate,
                "capacity_pct": success_rate.map(|r| r * 100.0),
                "avg_ms": if s.executions > 0 { s.total_ms as f64 / s.executions as f64 } else { 0.0 },
                "last_event_at": s.last_ts,
            })
        })
        .collect();
    agents.sort_by(|a, b| {
        b["executions"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["executions"].as_u64().unwrap_or(0))
    });

    json!({
        "agents_with_data": agents.len(),
        "agents": agents,
        "total_events": stats.total,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// Snapshot JSON de las stats del bus — consumido por el endpoint
/// `/api/v1/subagents/events` y por ObservabilityAgent.
pub fn stats_snapshot() -> Value {
    let events = init();
    let stats = events.stats.read().unwrap_or_else(|e| e.into_inner());

    // Top agentes por tasa de fallo (min 3 ejecuciones para no rankear ruido).
    let mut ranked: Vec<(&String, &AgentStats)> = stats
        .agents
        .iter()
        .filter(|(_, s)| s.executions >= 3)
        .collect();
    ranked.sort_by(|a, b| {
        let fa = a.1.failures as f64 / a.1.executions as f64;
        let fb = b.1.failures as f64 / b.1.executions as f64;
        fb.partial_cmp(&fa).unwrap_or(std::cmp::Ordering::Equal)
    });
    let top_failing: Vec<Value> = ranked
        .iter()
        .take(TOP_AGENTS_CAP)
        .map(|(name, s)| {
            json!({
                "agent": name,
                "executions": s.executions,
                "failures": s.failures,
                "successes": s.successes,
                "failure_rate": s.failures as f64 / s.executions as f64,
                "avg_ms": if s.executions > 0 { s.total_ms as f64 / s.executions as f64 } else { 0.0 },
                "last_event_at": s.last_ts,
            })
        })
        .collect();

    let recent: Vec<Value> = stats
        .recent
        .iter()
        .rev()
        .take(20)
        .map(|e| {
            json!({
                "event": e.event,
                "source": e.source,
                "agent_name": e.agent_name,
                "task_type": e.task_type,
                "success": e.success,
                "execution_time_ms": e.execution_time_ms,
                "timestamp": e.timestamp,
            })
        })
        .collect();

    json!({
        "total_events": stats.total,
        "by_event": stats.by_event,
        "top_failing_agents": top_failing,
        "recent_events": recent,
        "stream": events::stream_name(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}
