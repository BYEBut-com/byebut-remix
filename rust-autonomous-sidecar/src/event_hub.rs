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
//! - `BYEBUT_STATS_AUTOSAVE_SECS` — intervalo del snapshot a disco
//!   (default 300, 0 = off). `BYEBUT_STATS_AUTORESTORE=off` desactiva el
//!   restore al boot. `BYEBUT_STATS_FILE` pisa el path default
//!   `.local-runtime/event-stats.json`.
//!
//! Persistencia del acumulado (2026-11-20): las stats son in-process; el
//! stream Redis es la fuente durable. Dos caminos de recuperación:
//! - `BYEBUT_EVENTS_FROM=0` al boot → replay completo del stream (reconstruye
//!   conteos, percentiles y filtros por repo de forma exacta).
//! - `GET /api/v1/subagents/capacity/export` + `POST .../capacity/restore` →
//!   snapshot JSON de todo `EventStats` (agentes, repos, latencias,
//!   calibración, últimos 100 eventos) para restaurar sin replay masivo.
//!   `seen`/dedup no se exporta: tras restore los eventos nuevos siguen
//!   deduplicando normal (local dispatch + relectura del stream).

use rust_shared_modules::events::{self, AgentEvent, EventHub};
use rust_shared_modules::learning::sanitize_repo;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::sync::{Arc, OnceLock, RwLock};

use crate::realtime_intelligence::{
    Event as IntelEvent, EventPayload as IntelPayload, EventProcessor, EventSeverity,
    EventStream, EventType,
};

/// Processor del realtime_intelligence EventStream: eventos Warning+
/// quedan en logs estructurados (tracing) — antes ningún evento del bus
/// escalaba a warn/error, todo era invisible fuera de stats JSON.
struct SeverityLogProcessor;

impl EventProcessor for SeverityLogProcessor {
    fn process(&self, event: &IntelEvent) -> Result<(), String> {
        let msg = format!(
            "[intel:{}] {:?} / {:?} — {}",
            event.source,
            event.event_type,
            event.severity,
            event
                .payload
                .data
                .get("summary")
                .and_then(|v| v.as_str())
                .unwrap_or("agent event")
        );
        match event.severity {
            EventSeverity::Warning => tracing::warn!("{}", msg),
            EventSeverity::Error
            | EventSeverity::Critical
            | EventSeverity::Fatal => tracing::error!("{}", msg),
            _ => tracing::debug!("{}", msg),
        }
        Ok(())
    }

    fn can_handle(&self, _event_type: &EventType) -> bool {
        true
    }
}

const RECENT_EVENTS_CAP: usize = 100;
const TOP_AGENTS_CAP: usize = 10;
/// Ventana de dedup: un mismo evento llega dos veces al hub — una por el
/// dispatch local del publish y otra cuando el consumer XREAD lo relee
/// del stream. La clave natural (event+ids+timestamp) es idéntica en ambas
/// copias porque el timestamp viaja serializado en el evento.
const DEDUP_CAP: usize = 1_000;

/// Cuántas muestras de latencia retiene cada agente para percentiles.
/// Ring buffer acotado — con ~41 agentes y cap 200 el costo es trivial.
const LATENCY_SAMPLES_CAP: usize = 200;

/// Calibración predictiva por agente: pares (score predicho por
/// PredictionBridge, impacto real observado). Misma fórmula de impacto
/// que el feedback a :8087 (`0.75·success + 0.25·speed_score`) — si esa
/// fórmula cambia en `subagents/mod.rs`, actualizar acá también.
#[derive(Default)]
struct PredictionStats {
    samples: u64,
    score_sum: f64,
    actual_sum: f64,
    abs_err_sum: f64,
}

/// Score de impacto real — espejo de la fórmula usada en el feedback
/// `record_feedback` de `subagents/mod.rs` (agent_perf).
fn actual_impact_score(success: bool, exec_ms: u64) -> f64 {
    let success_component = if success { 1.0 } else { 0.0 };
    let speed_score = (1.0 - (exec_ms as f64 / 30_000.0)).clamp(0.0, 1.0);
    (0.75 * success_component + 0.25 * speed_score).clamp(0.0, 1.0)
}

#[derive(Default)]
struct AgentStats {
    executions: u64,
    successes: u64,
    failures: u64,
    /// Fallos atribuidos por scope de observador (hechos relacionales —
    /// ver docs/QUANTUM_INSPIRATIONS_BYEBUT.md §1): cada ejecución fallida
    /// se clasifica con `subagents::classify_failure_kind` y se estampa
    /// como `payload.failure_kind` al publicar. Claves: agent_error,
    /// caller_error, infra_error, unclassified, unstamped (eventos
    /// remotos/legacy sin failure_kind — se tratan como unclassified).
    /// Sin este desglose, un caller que manda input inválido o una
    /// dependencia caída contaminaban el success_rate del agente (B2).
    failure_scopes: BTreeMap<String, u64>,
    total_ms: u64,
    last_ts: String,
    /// Últimas N latencias observadas (execution_time_ms del evento) —
    /// base de percentiles reales, no promedios inventados.
    latencies_ms: VecDeque<u64>,
    /// Wall clock total por ejecución (cuando el caller lo midió).
    total_wall_ms: u64,
    wall_latencies_ms: VecDeque<u64>,
    /// Pares predicción→outcome observados en el bus (payload.prediction).
    prediction: PredictionStats,
}

#[derive(Default)]
struct EventStats {
    total: u64,
    by_event: HashMap<String, u64>,
    /// Conteo por repo del evento (`repo` del AgentEvent; "unscoped"
    /// para eventos de infraestructura sin repo declarado).
    by_repo: BTreeMap<String, u64>,
    agents: HashMap<String, AgentStats>,
    /// Stats por (repo, agente) — mismo shape que `agents` pero scoped.
    /// Clave (repo, agent_name); solo eventos con repo declarado. Es lo
    /// que alimenta `GET /capacity?repo=` — sin esto un workspace veía el
    /// historial mezclado de todos los repos.
    repo_agents: HashMap<(String, String), AgentStats>,
    recent: VecDeque<AgentEvent>,
    /// Claves de dedup recientes (FIFO). Ver DEDUP_CAP.
    seen: HashSet<String>,
    seen_order: VecDeque<String>,
}

/// Eventos que representan el outcome de una ejecución de agente.
/// `agent.completed` = resultado real (success true/false);
/// `agent.pending_approval` = task frenada por capability gate
/// (success=None → "undecided", fuera del denominador de success_rate);
/// `agent.gated` = task frenada por containment/silicon gate — tampoco
/// ejecutó ni falló (mismo criterio que pending_approval).
/// Todo otro `agent.*`/`verification.*` es señal de lifecycle, no una
/// ejecución — no debe mover executions/successes/failures.
fn is_execution_outcome(event: &str) -> bool {
    matches!(
        event,
        "agent.completed" | "agent.pending_approval" | "agent.gated"
    )
}

/// Fallos atribuibles al agente: todos menos los probados caller/infra.
/// Computado por sustracción (no por suma de scopes) para que fallos
/// legacy/unstamped — snapshots restaurados, eventos remotos sin
/// failure_kind — sigan contando como atribuibles por conservador:
/// la salud del agente no mejora por falta de evidencia en su contra.
fn attributable_failures(s: &AgentStats) -> u64 {
    let exonerated = s.failure_scopes.get("caller_error").copied().unwrap_or(0)
        + s.failure_scopes.get("infra_error").copied().unwrap_or(0)
        + s.failure_scopes.get("verification_negative").copied().unwrap_or(0);
    s.failures.saturating_sub(exonerated)
}

/// success_rate sobre outcomes decididos — TODOS los fallos.
fn decided_success_rate(s: &AgentStats) -> Option<f64> {
    let decided = s.successes + s.failures;
    (decided > 0).then(|| s.successes as f64 / decided as f64)
}

/// success_rate atribuible: successes / (successes + fallos del agente).
/// Responde "¿está roto ESTE agente?" sin que errores del caller o de
/// infraestructura lo contaminen (gap B2 — hechos relacionales).
fn attributable_success_rate(s: &AgentStats) -> Option<f64> {
    let denom = s.successes + attributable_failures(s);
    (denom > 0).then(|| s.successes as f64 / denom as f64)
}

/// Acumula un evento en un AgentStats (global o slice por repo).
/// Extraído de `EventStats::record` para reutilizar en ambas vistas.
fn accumulate_agent(stats: &mut AgentStats, event: &AgentEvent) {
    stats.executions += 1;
    let exec_ms = event.execution_time_ms.unwrap_or(0);
    stats.total_ms += exec_ms;
    stats.last_ts = event.timestamp.clone();
    if exec_ms > 0 {
        stats.latencies_ms.push_back(exec_ms);
        while stats.latencies_ms.len() > LATENCY_SAMPLES_CAP {
            stats.latencies_ms.pop_front();
        }
    }
    if let Some(wall) = event.wall_time_ms {
        if wall > 0 {
            stats.total_wall_ms += wall;
            stats.wall_latencies_ms.push_back(wall);
            while stats.wall_latencies_ms.len() > LATENCY_SAMPLES_CAP {
                stats.wall_latencies_ms.pop_front();
            }
        }
    }
    match event.success {
        Some(true) => stats.successes += 1,
        Some(false) => {
            stats.failures += 1;
            let scope = event
                .payload
                .get("failure_kind")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("unclassified");
            *stats.failure_scopes.entry(scope.to_string()).or_insert(0) += 1;
        }
        None => {}
    }
    // Calibración predictiva: si el evento trae payload.prediction.score
    // (lo estampa el orquestador tras consultar PredictionBridge) y hay
    // outcome real (success + latencia), se acumula el par predicho-real.
    // Es la evidencia durable para medir si el predictor acierta — el
    // score heurístico deja de ser una caja negra.
    if let (Some(success), Some(exec_ms)) = (event.success, event.execution_time_ms) {
        if let Some(score) = event
            .payload
            .pointer("/prediction/score")
            .and_then(|v| v.as_f64())
        {
            let actual = actual_impact_score(success, exec_ms);
            let p = &mut stats.prediction;
            p.samples += 1;
            p.score_sum += score;
            p.actual_sum += actual;
            p.abs_err_sum += (score - actual).abs();
        }
    }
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
        *self
            .by_repo
            .entry(
                event
                    .repo
                    .clone()
                    .unwrap_or_else(|| "unscoped".to_string()),
            )
            .or_insert(0) += 1;
        // Solo los eventos-outcome de ejecución alimentan AgentStats.
        // `agent.failed` es notificación duplicada de `agent.completed`
        // (misma ejecución, success=false → contaba doble), y eventos
        // como `verification.rejected`/`handoff`/`write_intent` no son
        // ejecuciones — antes contaminaban executions/failures.
        if let Some(agent) = &event.agent_name {
            if is_execution_outcome(&event.event) {
                accumulate_agent(self.agents.entry(agent.clone()).or_default(), event);
                // Slice por repo: misma acumulación scoped. Eventos sin repo
                // declarado solo cuentan en la vista global.
                if let Some(repo) = event.repo.as_deref() {
                    accumulate_agent(
                        self.repo_agents
                            .entry((repo.to_string(), agent.clone()))
                            .or_default(),
                        event,
                    );
                }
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
    /// EventStream de realtime_intelligence — consume los mismos eventos
    /// de agentes que el hub (wire 2026-11-18: antes era archivo muerto).
    pub intel_stream: Arc<EventStream>,
}

static EVENTS: OnceLock<Arc<SidecarEvents>> = OnceLock::new();

/// Inicializa el bus: hub + subscriber de stats + consumer Redis.
/// Idempotente — seguro llamar desde main y desde tests/bins.
pub fn init() -> Arc<SidecarEvents> {
    let events = EVENTS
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

            // EventStream de realtime_intelligence con processor de
            // severidad — los eventos agent.* también pasan por el stream
            // CEP in-process (cierra el wiring del módulo huérfano).
            let mut intel_stream = EventStream::new("agent-lifecycle".to_string());
            intel_stream.add_processor(Box::new(SeverityLogProcessor));
            let intel_stream = Arc::new(intel_stream);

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

            // Restore del último snapshot en disco — las métricas del bus
            // sobreviven restarts sin replay del stream Redis.
            restore_stats_from_disk(&stats);

            Arc::new(SidecarEvents {
                hub,
                stats,
                intel_stream,
            })
        })
        .clone();
    spawn_stats_autosave(&events);
    events
}

/// Despacha un AgentEvent ya construido: hub local (stats) +
/// realtime_intelligence EventStream + XADD al stream Redis
/// (fire-and-forget, timeout 5s — Redis nunca bloquea la ejecución).
/// `intel_type`/`severity`/`summary` definen la clasificación del evento
/// en el stream CEP (warning+ escala a logs warn/error).
fn dispatch_agent_event(
    events: &SidecarEvents,
    event: AgentEvent,
    intel_type: EventType,
    severity: EventSeverity,
    summary: String,
) {
    // Dispatch local primero: los stats reflejan la ejecución aunque el
    // XADD falle o Redis no esté configurado.
    events.hub.dispatch(&event);

    // realtime_intelligence EventStream: el mismo evento alimenta el
    // stream CEP — fallos de agentes escalan a logs warn/error.
    let intel_event = IntelEvent {
        id: format!(
            "intel-{}-{}",
            event.task_id.as_deref().unwrap_or(""),
            event.agent_name.as_deref().unwrap_or("")
        ),
        event_type: intel_type,
        severity,
        timestamp: chrono::Utc::now().to_rfc3339(),
        source: "subagent-orchestrator".to_string(),
        payload: IntelPayload {
            data: json!({
                "summary": summary,
                "task_id": event.task_id,
                "agent_name": event.agent_name,
                "task_type": event.task_type,
                "success": event.success,
                "execution_time_ms": event.execution_time_ms,
            }),
            metadata: HashMap::new(),
        },
        correlation_id: event.task_id.clone(),
        causation_id: None,
    };
    // publish es síncrono y barato (processors en memoria) — nunca bloquea.
    let _ = events.intel_stream.publish(intel_event);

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

/// Publica `agent.completed`: dispatch local inmediato + XADD al stream
/// (fire-and-forget, timeout 5s — Redis nunca bloquea la ejecución).
/// `repo`: repo/workspace del task (`None` → `repo_tag()` = BYEBUT_REPO
/// o `byebut-remix`) — namespacing multi-repo del event bus.
pub fn publish_agent_completed(
    task_id: &str,
    agent_name: &str,
    task_type: &str,
    success: bool,
    execution_time_ms: u64,
    wall_time_ms: Option<u64>,
    repo: Option<String>,
    payload: Option<serde_json::Value>,
) {
    let events = init();
    let mut event = match wall_time_ms {
        Some(wall) => AgentEvent::agent_completed_with_wall(
            "rust-autonomous-sidecar",
            task_id,
            agent_name,
            task_type,
            success,
            execution_time_ms,
            wall,
        ),
        None => AgentEvent::agent_completed(
            "rust-autonomous-sidecar",
            task_id,
            agent_name,
            task_type,
            success,
            execution_time_ms,
        ),
    };
    event.repo = repo
        .as_deref()
        .and_then(sanitize_repo)
        .or_else(|| Some(rust_shared_modules::learning::repo_tag()));
    // Payload extra del caller (p.ej. contexto predictivo del orquestador).
    // Null = sin payload, igual que antes.
    if let Some(p) = payload {
        event.payload = p;
    }
    let (intel_type, severity) = if success {
        (EventType::SystemMetric, EventSeverity::Info)
    } else {
        (EventType::ApplicationError, EventSeverity::Error)
    };
    let summary = format!(
        "agent {} ({}) {}",
        agent_name,
        task_type,
        if success { "ok" } else { "FAILED" }
    );
    dispatch_agent_event(&events, event, intel_type, severity, summary);
}

/// Publica `agent.pending_approval`: la capability gate frenó la task —
/// NO ejecutó ni falló, espera aprobación humana. `success=None` la deja
/// "undecided" en los stats (fuera del denominador de success_rate —
/// antes cada invocación gated descontaba como failure: 107 approvals
/// acumuladas en repair_approvals.json) y el tipo de evento propio la
/// hace visible en by_event/recent sin disfrazarla de fallo.
#[allow(clippy::too_many_arguments)]
pub fn publish_agent_pending_approval(
    task_id: &str,
    agent_name: &str,
    task_type: &str,
    approval_id: &str,
    execution_time_ms: u64,
    wall_time_ms: Option<u64>,
    repo: Option<String>,
    payload: Option<serde_json::Value>,
) {
    let events = init();
    let mut event = AgentEvent::new("agent.pending_approval", "rust-autonomous-sidecar");
    event.task_id = Some(task_id.to_string());
    event.agent_name = Some(agent_name.to_string());
    event.task_type = Some(task_type.to_string());
    event.success = None;
    event.execution_time_ms = Some(execution_time_ms);
    if let Some(wall) = wall_time_ms {
        if wall > 0 {
            event.wall_time_ms = Some(wall);
        }
    }
    event.repo = repo
        .as_deref()
        .and_then(sanitize_repo)
        .or_else(|| Some(rust_shared_modules::learning::repo_tag()));
    let mut p = payload.unwrap_or_else(|| json!({}));
    if let Some(obj) = p.as_object_mut() {
        obj.insert("status".to_string(), json!("pending_approval"));
        obj.insert("approval_id".to_string(), json!(approval_id));
    } else {
        p = json!({
            "status": "pending_approval",
            "approval_id": approval_id,
        });
    }
    event.payload = p;
    dispatch_agent_event(
        &events,
        event,
        EventType::SystemWarning,
        EventSeverity::Warning,
        format!(
            "agent {} ({}) pending_approval {}",
            agent_name, task_type, approval_id
        ),
    );
}

/// Publica `agent.gated`: un gate pre-ejecución (containment halt/
/// throttle/reject, silicon binning) frenó la task — el agente NO corrió.
/// `success=None` la deja "undecided" en los stats: antes cada rechazo
/// de containment/silicon se registraba como failure del agente y
/// envenenaba su success_rate (un solo failure_streak llegó a marcar
/// cientos de fallos repartidos entre agentes que nunca ejecutaron).
pub fn publish_agent_gated(
    task_id: &str,
    agent_name: &str,
    task_type: &str,
    gate_reason: &str,
    execution_time_ms: u64,
    wall_time_ms: Option<u64>,
    repo: Option<String>,
    payload: Option<serde_json::Value>,
) {
    let events = init();
    let mut event = AgentEvent::new("agent.gated", "rust-autonomous-sidecar");
    event.task_id = Some(task_id.to_string());
    event.agent_name = Some(agent_name.to_string());
    event.task_type = Some(task_type.to_string());
    event.success = None;
    event.execution_time_ms = Some(execution_time_ms);
    if let Some(wall) = wall_time_ms {
        if wall > 0 {
            event.wall_time_ms = Some(wall);
        }
    }
    event.repo = repo
        .as_deref()
        .and_then(sanitize_repo)
        .or_else(|| Some(rust_shared_modules::learning::repo_tag()));
    let mut p = payload.unwrap_or_else(|| json!({}));
    if let Some(obj) = p.as_object_mut() {
        obj.insert("status".to_string(), json!("gated"));
        obj.insert("gate_reason".to_string(), json!(gate_reason));
    } else {
        p = json!({
            "status": "gated",
            "gate_reason": gate_reason,
        });
    }
    event.payload = p;
    dispatch_agent_event(
        &events,
        event,
        EventType::SystemWarning,
        EventSeverity::Warning,
        format!(
            "agent {} ({}) gated: {}",
            agent_name, task_type, gate_reason
        ),
    );
}

/// Errores de gates pre-ejecución que NO son fallas del agente:
/// containment (halt global, throttle de budget, suspensión de par,
/// cuarentena smoke, profundidad) y silicon (binning/thermal shed).
/// El task se frenó antes de correr — success=None, fuera del
/// denominador de success_rate (mismo criterio que pending_approval).
fn is_gate_rejection(error: &str) -> bool {
    let e = error.trim_start();
    e.starts_with("CONTAINMENT ") || e.starts_with("SILICON REJECTED:")
}

/// Publica el resultado de una ejecución de agente decidiendo por el
/// error: `pending_approval:<id>` (capability gate) →
/// `agent.pending_approval` con success=None (fuera del success_rate);
/// gates pre-ejecución (containment/silicon) → `agent.gated`, mismo
/// criterio: la task nunca corrió. Cualquier otro resultado →
/// `agent.completed` con success real.
/// Único punto de clasificación — todos los publishers del sidecar
/// deberían pasar por acá.
#[allow(clippy::too_many_arguments)]
pub fn publish_agent_outcome(
    task_id: &str,
    agent_name: &str,
    task_type: &str,
    success: bool,
    error: Option<&str>,
    execution_time_ms: u64,
    wall_time_ms: Option<u64>,
    repo: Option<String>,
    payload: Option<serde_json::Value>,
) {
    // Gates pre-ejecución (containment/silicon): la task nunca corrió —
    // no es failure del agente. Va antes del branch de fallo real para
    // que no publique agent.failed ni descuente success_rate.
    if !success {
        if let Some(err) = error {
            if is_gate_rejection(err) {
                publish_agent_gated(
                    task_id,
                    agent_name,
                    task_type,
                    err,
                    execution_time_ms,
                    wall_time_ms,
                    repo,
                    payload,
                );
                return;
            }
        }
    }
    if let Some(approval_id) = error.and_then(|e| e.strip_prefix("pending_approval:")) {
        publish_agent_pending_approval(
            task_id,
            agent_name,
            task_type,
            approval_id,
            execution_time_ms,
            wall_time_ms,
            repo,
            payload,
        );
    } else {
        // Si hay error real (no pending_approval), publicar agent.failed
        if !success && error.is_some() {
            publish_agent_failed(
                agent_name,
                error.unwrap_or("unknown error"),
                task_id,
            );
        }
        // Scope de observador (B2): sellar failure_kind en el payload
        // para que AgentStats pueda atribuir el fallo (agent vs caller
        // vs infra) sin tener el error crudo en el evento completed.
        let payload = stamp_failure_kind(payload, success, error);
        publish_agent_completed(
            task_id,
            agent_name,
            task_type,
            success,
            execution_time_ms,
            wall_time_ms,
            repo,
            payload,
        );
    }
}

/// Merge `failure_kind` (salida de `subagents::classify_failure_kind`)
/// en el payload del evento `agent.completed`. Solo se sella en fallos;
/// en éxito el payload queda intacto. `None` + fallo → "unclassified",
/// mismo criterio que el classifier.
fn stamp_failure_kind(
    payload: Option<serde_json::Value>,
    success: bool,
    error: Option<&str>,
) -> Option<serde_json::Value> {
    if success {
        return payload;
    }
    let kind = crate::subagents::classify_failure_kind(error).to_string();
    let mut p = payload.unwrap_or_else(|| json!({}));
    if let Some(obj) = p.as_object_mut() {
        obj.insert("failure_kind".to_string(), json!(kind));
    } else {
        p = json!({ "failure_kind": kind });
    }
    Some(p)
}

/// Publica un `AgentEvent` arbitrario (no `agent.completed`): dispatch
/// local al hub + XADD al stream si REDIS_URL está definido. Mismo
/// contrato fire-and-forget que `publish_agent_completed` — nunca
/// bloquea al caller. Usado por el smoke scheduler (`smoke.completed`)
/// y cualquier publicador de eventos de infraestructura.
pub fn publish_custom(event: AgentEvent) {
    let events = init();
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
                        tracing::debug!("event bus: XADD custom failed (non-blocking): {}", e)
                    }
                    Err(_) => {
                        tracing::debug!("event bus: XADD custom timeout 5s (non-blocking)")
                    }
                }
            });
        }
    }
}

/// Publica `agent.failed` — eventos de fallo de agente con contexto
pub fn publish_agent_failed(agent: &str, error: &str, task_id: &str) {
    let events = init();
    let event = AgentEvent {
        event: "agent.failed".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: Some(task_id.to_string()),
        agent_name: Some(agent.to_string()),
        task_type: Some("failure".to_string()),
        success: Some(false),
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({
            "error": error,
            "failure_kind": crate::subagents::classify_failure_kind(Some(error)),
        }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    dispatch_agent_event(
        &events,
        event,
        EventType::ApplicationError,
        EventSeverity::Error,
        format!("agent {} failed: {}", agent, error),
    );
}

/// Publica `verification.rejected` — verificación rechazada con razón
pub fn publish_verification_rejected(agent: &str, reason: &str, task_id: &str) {
    let events = init();
    let event = AgentEvent {
        event: "verification.rejected".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: Some(task_id.to_string()),
        agent_name: Some(agent.to_string()),
        task_type: Some("verification".to_string()),
        success: Some(false),
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({
            "reason": reason,
        }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    dispatch_agent_event(
        &events,
        event,
        EventType::SystemWarning,
        EventSeverity::Warning,
        format!("verification rejected for {}: {}", agent, reason),
    );
}

/// Publica `proposal.implemented` — propuesta implementada con outcome
pub fn publish_proposal_implemented(agent: &str, proposal_id: &str, outcome: &str) {
    let events = init();
    let event = AgentEvent {
        event: "proposal.implemented".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: Some(proposal_id.to_string()),
        agent_name: Some(agent.to_string()),
        task_type: Some("proposal".to_string()),
        success: Some(true),
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({
            "outcome": outcome,
        }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    dispatch_agent_event(
        &events,
        event,
        EventType::SystemMetric,
        EventSeverity::Info,
        format!("proposal {} implemented by {}: {}", proposal_id, agent, outcome),
    );
}

/// Publica `write_intent` — intent de escritura al workspace
pub fn publish_write_intent(agent: &str, target: &str, task_id: &str) {
    let events = init();
    let event = AgentEvent {
        event: "write_intent".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: Some(task_id.to_string()),
        agent_name: Some(agent.to_string()),
        task_type: Some("write".to_string()),
        success: None,
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({
            "target": target,
        }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    dispatch_agent_event(
        &events,
        event,
        EventType::SystemMetric,
        EventSeverity::Info,
        format!("write intent by {} to {}", agent, target),
    );
}

/// Publica `handoff` — handoff entre agentes
pub fn publish_handoff(from_agent: &str, to_agent: &str, task_id: &str) {
    let events = init();
    let event = AgentEvent {
        event: "handoff".to_string(),
        source: "rust-autonomous-sidecar".to_string(),
        task_id: Some(task_id.to_string()),
        agent_name: Some(from_agent.to_string()),
        task_type: Some("handoff".to_string()),
        success: None,
        execution_time_ms: None,
        wall_time_ms: None,
        repo: Some(rust_shared_modules::learning::repo_tag()),
        payload: json!({
            "from": from_agent,
            "to": to_agent,
        }),
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    dispatch_agent_event(
        &events,
        event,
        EventType::SystemMetric,
        EventSeverity::Info,
        format!("handoff from {} to {}", from_agent, to_agent),
    );
}

/// Percentiles reales sobre las muestras observadas (nearest-rank).
/// Devuelve (p50, p95, p99) en ms; `None` si no hay muestras — nunca
/// se inventa un número para agentes sin datos.
fn latency_percentiles(samples: &VecDeque<u64>) -> (Option<u64>, Option<u64>, Option<u64>) {
    if samples.is_empty() {
        return (None, None, None);
    }
    let mut sorted: Vec<u64> = samples.iter().copied().collect();
    sorted.sort_unstable();
    let pick = |pct: f64| -> u64 {
        // nearest-rank: ceil(p/100 * n) - 1
        let rank = ((pct / 100.0) * sorted.len() as f64).ceil() as usize;
        sorted[rank.saturating_sub(1).min(sorted.len() - 1)]
    };
    (Some(pick(50.0)), Some(pick(95.0)), Some(pick(99.0)))
}

/// Bloque de calibración predictiva de una fila. `null` cuando el agente
/// nunca trajo payload.prediction — no se inventa calibración sin datos.
fn prediction_block(p: &PredictionStats) -> Value {
    if p.samples == 0 {
        return Value::Null;
    }
    let n = p.samples as f64;
    json!({
        "samples": p.samples,
        "avg_predicted": p.score_sum / n,
        "avg_actual": p.actual_sum / n,
        "mae": p.abs_err_sum / n,
    })
}

/// Fila de capacidad para un agente (global o slice de repo).
fn capacity_row(name: &str, s: &AgentStats, repo: Option<&str>) -> Value {
    let decided = s.successes + s.failures;
    let success_rate = decided_success_rate(s);
    let attributable_rate = attributable_success_rate(s);
    let (p50, p95, p99) = latency_percentiles(&s.latencies_ms);
    let (wp50, wp95, wp99) = latency_percentiles(&s.wall_latencies_ms);
    let mut row = json!({
        "agent": name,
        "executions": s.executions,
        "successes": s.successes,
        "failures": s.failures,
        "undecided": s.executions.saturating_sub(decided),
        "success_rate": success_rate,
        "capacity_pct": success_rate.map(|r| r * 100.0),
        // Scope de observador (B2): desglose de fallos por causa y la
        // tasa que responde "¿está roto el agente?" sin contaminación
        // de caller/infra. `failure_scopes` incluye scopes históricos
        // de snapshots viejos (vacío si nunca se selló failure_kind).
        "failure_scopes": serde_json::to_value(&s.failure_scopes)
            .unwrap_or(serde_json::Value::Null),
        "agent_faults": attributable_failures(s),
        "success_rate_attributable": attributable_rate,
        "capacity_pct_attributable": attributable_rate.map(|r| r * 100.0),
        "avg_ms": if s.executions > 0 { s.total_ms as f64 / s.executions as f64 } else { 0.0 },
        "p50_ms": p50,
        "p95_ms": p95,
        "p99_ms": p99,
        "latency_samples": s.latencies_ms.len(),
        "avg_wall_ms": if !s.wall_latencies_ms.is_empty() {
            Some(s.total_wall_ms as f64 / s.wall_latencies_ms.len() as f64)
        } else {
            None
        },
        "wall_p50_ms": wp50,
        "wall_p95_ms": wp95,
        "wall_p99_ms": wp99,
        "wall_samples": s.wall_latencies_ms.len(),
        "last_event_at": s.last_ts,
        "prediction": prediction_block(&s.prediction),
    });
    if let Some(r) = repo {
        row["repo"] = json!(r);
    }
    row
}

fn sort_agents(agents: &mut Vec<Value>) {
    agents.sort_by(|a, b| {
        b["executions"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["executions"].as_u64().unwrap_or(0))
    });
}

/// Snapshot de capacidad global — una fila por agente con métricas
/// reales acumuladas del bus (todos los repos mezclados, como antes).
/// Cada fila incluye `repos` (desglose por repo) y `prediction`
/// (calibración predicho-vs-real cuando hay datos).
pub fn capacity_snapshot() -> Value {
    capacity_snapshot_scoped(None)
}

/// Snapshot de capacidad scoped a un repo: solo eventos con ese `repo`.
/// `repo` se compara contra el tag sanitizado — pasar el nombre del
/// workspace (p.ej. "byebut-remix", "ssgrok-workspace").
pub fn capacity_snapshot_for_repo(repo: &str) -> Value {
    capacity_snapshot_scoped(Some(repo))
}

fn capacity_snapshot_scoped(repo: Option<&str>) -> Value {
    let events = init();
    let stats = events.stats.read().unwrap_or_else(|e| e.into_inner());

    let mut agents: Vec<Value> = if let Some(repo) = repo {
        // Mismo sanitize que los tags guardados — "ByeBut Remix" matchea
        // "byebut-remix". Si no sanitiza, se usa el trim crudo (puede no
        // matchear nada: resultado honesto, no error).
        let repo = sanitize_repo(repo)
            .unwrap_or_else(|| repo.trim().to_string());
        let repo = repo.as_str();
        stats
            .repo_agents
            .iter()
            .filter(|((r, _), _)| r == repo)
            .map(|((_, name), s)| capacity_row(name, s, Some(repo)))
            .collect()
    } else {
        stats
            .agents
            .iter()
            .map(|(name, s)| {
                let mut row = capacity_row(name, s, None);
                // Desglose por repo: {repo: {executions, success_rate, avg_ms, p95_ms}}
                let mut repos: Vec<(&String, &AgentStats)> = stats
                    .repo_agents
                    .iter()
                    .filter(|((_, a), _)| a == name)
                    .map(|((r, _), s)| (r, s))
                    .collect();
                repos.sort_by(|a, b| a.0.cmp(b.0));
                let repos_json: serde_json::Map<String, Value> = repos
                    .into_iter()
                    .map(|(r, s)| {
                        let success_rate = decided_success_rate(s);
                        let attributable_rate = attributable_success_rate(s);
                        (
                            r.clone(),
                            json!({
                                "executions": s.executions,
                                "success_rate": success_rate,
                                "capacity_pct": success_rate.map(|x| x * 100.0),
                                "success_rate_attributable": attributable_rate,
                                "capacity_pct_attributable": attributable_rate.map(|x| x * 100.0),
                                "failure_scopes": serde_json::to_value(&s.failure_scopes)
                                    .unwrap_or(serde_json::Value::Null),
                                "agent_faults": attributable_failures(s),
                                "avg_ms": if s.executions > 0 { s.total_ms as f64 / s.executions as f64 } else { 0.0 },
                                "p95_ms": latency_percentiles(&s.latencies_ms).1,
                                "prediction": prediction_block(&s.prediction),
                            }),
                        )
                    })
                    .collect();
                if !repos_json.is_empty() {
                    row["repos"] = Value::Object(repos_json);
                }
                row
            })
            .collect()
    };
    sort_agents(&mut agents);

    let mut out = json!({
        "agents_with_data": agents.len(),
        "agents": agents,
        "total_events": stats.total,
        "timestamp": chrono::Utc::now().to_rfc3339(),
    });
    if let Some(repo) = repo {
        out["repo"] = json!(repo);
        out["scope"] = json!("repo");
    } else {
        out["scope"] = json!("global");
    }
    out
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
                "failure_scopes": serde_json::to_value(&s.failure_scopes)
                    .unwrap_or(serde_json::Value::Null),
                "agent_faults": attributable_failures(s),
                "success_rate_attributable": attributable_success_rate(s),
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
                "repo": e.repo,
                "timestamp": e.timestamp,
            })
        })
        .collect();

    json!({
        "total_events": stats.total,
        "by_event": stats.by_event,
        "by_repo": stats.by_repo,
        "top_failing_agents": top_failing,
        "recent_events": recent,
        "stream": events::stream_name(),
        "persistence": persistence_status(),
        "timestamp": chrono::Utc::now().to_rfc3339(),
    })
}

/// Estado del autosave a disco — expuesto en `/api/v1/subagents/events`
/// para que el operador/dashboard vea si las métricas son durables sin
/// tener que revisar el filesystem.
pub fn persistence_status() -> Value {
    let path = stats_file_path();
    let exists = path.as_ref().map(|p| p.exists()).unwrap_or(false);
    let exported_at = path
        .as_ref()
        .filter(|p| p.exists())
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|c| serde_json::from_str::<Value>(&c).ok())
        .and_then(|v| v.get("exported_at").and_then(|x| x.as_str()).map(|s| s.to_string()));
    json!({
        "file": path.map(|p| p.display().to_string()),
        "autosave_secs": autosave_interval_secs(),
        "autorestore": !std::env::var("BYEBUT_STATS_AUTORESTORE")
            .map(|v| v.eq_ignore_ascii_case("off"))
            .unwrap_or(false),
        "snapshot_exists": exists,
        "snapshot_exported_at": exported_at,
    })
}

// ─── Snapshot export/restore (persistencia del acumulado) ─────────────
//
// El acumulado es in-process; el stream Redis es la fuente durable pero
// replay completo (BYEBUT_EVENTS_FROM=0) puede ser costoso en streams
// grandes. Estos dos endpoints dan el camino corto: exportar el estado
// agregado (conteos, percentiles via samples, calibración, últimos 100
// eventos) y restaurarlo tras un restart sin replay.
//
// `seen`/`seen_order` (dedup) NO se exportan: tras restore los eventos
// nuevos siguen deduplicando bien — el primer registro (dispatch local o
// lectura del stream) vuelve a poblar `seen`.

fn agent_stats_to_json(s: &AgentStats) -> Value {
    json!({
        "executions": s.executions,
        "successes": s.successes,
        "failures": s.failures,
        "total_ms": s.total_ms,
        "last_ts": s.last_ts,
        "latencies_ms": s.latencies_ms.iter().copied().collect::<Vec<u64>>(),
        "total_wall_ms": s.total_wall_ms,
        "wall_latencies_ms": s.wall_latencies_ms.iter().copied().collect::<Vec<u64>>(),
        "failure_scopes": serde_json::to_value(&s.failure_scopes)
            .unwrap_or(serde_json::Value::Null),
        "prediction": {
            "samples": s.prediction.samples,
            "score_sum": s.prediction.score_sum,
            "actual_sum": s.prediction.actual_sum,
            "abs_err_sum": s.prediction.abs_err_sum,
        },
    })
}

fn latencies_from_json(v: Option<&Value>) -> VecDeque<u64> {
    let mut out: VecDeque<u64> = v
        .and_then(|a| a.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_u64())
                .collect::<Vec<u64>>()
        })
        .unwrap_or_default()
        .into_iter()
        .collect();
    while out.len() > LATENCY_SAMPLES_CAP {
        out.pop_front();
    }
    out
}

fn agent_stats_from_json(v: &Value) -> Result<AgentStats, String> {
    let u64f = |k: &str| v.get(k).and_then(|x| x.as_u64()).unwrap_or(0);
    let prediction = v.get("prediction").cloned().unwrap_or(Value::Null);
    let p_u64 = |k: &str| prediction.get(k).and_then(|x| x.as_u64()).unwrap_or(0);
    let p_f64 = |k: &str| prediction.get(k).and_then(|x| x.as_f64()).unwrap_or(0.0);
    Ok(AgentStats {
        executions: u64f("executions"),
        successes: u64f("successes"),
        failures: u64f("failures"),
        total_ms: u64f("total_ms"),
        last_ts: v
            .get("last_ts")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        latencies_ms: latencies_from_json(v.get("latencies_ms")),
        total_wall_ms: u64f("total_wall_ms"),
        wall_latencies_ms: latencies_from_json(v.get("wall_latencies_ms")),
        failure_scopes: v
            .get("failure_scopes")
            .and_then(|m| m.as_object())
            .map(|m| {
                m.iter()
                    .filter_map(|(k, val)| val.as_u64().map(|n| (k.clone(), n)))
                    .collect()
            })
            .unwrap_or_default(),
        prediction: PredictionStats {
            samples: p_u64("samples"),
            score_sum: p_f64("score_sum"),
            actual_sum: p_f64("actual_sum"),
            abs_err_sum: p_f64("abs_err_sum"),
        },
    })
}

/// Exporta TODO el `EventStats` como JSON restaurable. Incluye los
/// últimos 100 eventos (`recent`) y los contadores globales — el restore
/// deja el bus como estaba antes del restart (salvo `seen`, ver arriba).
pub fn export_stats_snapshot() -> Value {
    let events = init();
    let stats = events.stats.read().unwrap_or_else(|e| e.into_inner());
    let mut snap = stats_snapshot_json(&stats);
    snap["stream"] = json!(events::stream_name());
    snap
}

/// Restaura `EventStats` desde un snapshot de `export_stats_snapshot`.
/// Reemplaza el estado completo (agentes, repo_agents, contadores,
/// recientes). `Err` si el JSON no tiene la forma esperada — el caller
/// decide si abortar o seguir con stats vacías.
pub fn restore_stats_snapshot(v: &Value) -> Result<(), String> {
    let events = init();
    let mut stats = events.stats.write().unwrap_or_else(|e| e.into_inner());
    restore_stats_into(&mut stats, v)
}

/// Núcleo del restore sobre un `EventStats` ya lockeado — usable desde
/// `init()` (antes de que `EVENTS` exista) sin recursión.
fn restore_stats_into(stats: &mut EventStats, v: &Value) -> Result<(), String> {
    let agents_v = v
        .get("agents")
        .and_then(|a| a.as_object())
        .ok_or_else(|| "snapshot sin campo 'agents'".to_string())?;
    let mut agents = HashMap::with_capacity(agents_v.len());
    for (name, sv) in agents_v {
        agents.insert(name.clone(), agent_stats_from_json(sv)?);
    }

    let mut repo_agents = HashMap::new();
    if let Some(map) = v.get("repo_agents").and_then(|a| a.as_object()) {
        for (key, sv) in map {
            let Some((repo, agent)) = key.split_once('\u{1f}') else {
                return Err(format!("repo_agents key malformada: {:?}", key));
            };
            repo_agents.insert(
                (repo.to_string(), agent.to_string()),
                agent_stats_from_json(sv)?,
            );
        }
    }

    let by_event: HashMap<String, u64> = v
        .get("by_event")
        .and_then(|m| m.as_object())
        .map(|m| {
            m.iter()
                .filter_map(|(k, x)| x.as_u64().map(|n| (k.clone(), n)))
                .collect()
        })
        .unwrap_or_default();
    let by_repo: BTreeMap<String, u64> = v
        .get("by_repo")
        .and_then(|m| m.as_object())
        .map(|m| {
            m.iter()
                .filter_map(|(k, x)| x.as_u64().map(|n| (k.clone(), n)))
                .collect()
        })
        .unwrap_or_default();
    let recent: VecDeque<AgentEvent> = v
        .get("recent")
        .and_then(|r| serde_json::from_value::<Vec<AgentEvent>>(r.clone()).ok())
        .map(|vec| {
            let mut dq: VecDeque<AgentEvent> = vec.into_iter().collect();
            while dq.len() > RECENT_EVENTS_CAP {
                dq.pop_front();
            }
            dq
        })
        .unwrap_or_default();

    stats.agents = agents;
    stats.repo_agents = repo_agents;
    stats.total = v.get("total").and_then(|x| x.as_u64()).unwrap_or(0);
    stats.by_event = by_event;
    stats.by_repo = by_repo;
    stats.recent = recent;
    // `seen`/`seen_order` se preservan: eventos nuevos deduplican igual.

    Ok(())
}

// ─── Autosave a disco (persistencia sin operador) ─────────────────────
//
// export/restore manual existe desde hace rato, pero dependía de que
// alguien lo invoque. Acá el bus se persiste solo: al boot restaura el
// último snapshot y un thread escribe uno nuevo cada
// `BYEBUT_STATS_AUTOSAVE_SECS` (default 300, 0 = off). Path:
// `BYEBUT_STATS_FILE` o `<workspace>/.local-runtime/event-stats.json`.
// Escritura atómica (tmp + rename) — un crash a mitad de write no
// corrompe el último snapshot válido. `BYEBUT_STATS_AUTORESTORE=off`
// desactiva el restore (útil para arrancar limpio en tests).

fn stats_file_path() -> Option<std::path::PathBuf> {
    if let Ok(p) = std::env::var("BYEBUT_STATS_FILE") {
        if !p.trim().is_empty() {
            return Some(std::path::PathBuf::from(p));
        }
    }
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()?
        .to_path_buf();
    Some(root.join(".local-runtime").join("event-stats.json"))
}

fn autosave_interval_secs() -> u64 {
    std::env::var("BYEBUT_STATS_AUTOSAVE_SECS")
        .ok()
        .and_then(|v| v.trim().parse().ok())
        .unwrap_or(300)
}

fn write_stats_file(snapshot: &Value) -> std::io::Result<()> {
    let Some(path) = stats_file_path() else {
        return Ok(());
    };
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, serde_json::to_vec_pretty(snapshot).unwrap_or_default())?;
    std::fs::rename(&tmp, &path)
}

/// Restaura el snapshot en disco si existe y es reciente (<30 días por
/// `exported_at`; snapshots viejos se ignoran para no resucitar stats
/// de otra época). Fail-open: cualquier error deja stats vacías.
fn restore_stats_from_disk(stats: &Arc<RwLock<EventStats>>) {
    if std::env::var("BYEBUT_STATS_AUTORESTORE")
        .map(|v| v.eq_ignore_ascii_case("off"))
        .unwrap_or(false)
    {
        return;
    }
    let Some(path) = stats_file_path() else {
        return;
    };
    let Ok(content) = std::fs::read_to_string(&path) else {
        return;
    };
    let Ok(v) = serde_json::from_str::<Value>(&content) else {
        tracing::warn!("event stats: snapshot corrupto en {}", path.display());
        return;
    };
    if let Some(ts) = v.get("exported_at").and_then(|x| x.as_str()) {
        if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(ts) {
            let age_days = chrono::Utc::now()
                .signed_duration_since(dt.with_timezone(&chrono::Utc))
                .num_days();
            if age_days > 30 {
                tracing::info!(
                    "event stats: snapshot de {} tiene {}d — skip restore",
                    ts,
                    age_days
                );
                return;
            }
        }
    }
    let mut guard = stats.write().unwrap_or_else(|e| e.into_inner());
    match restore_stats_into(&mut guard, &v) {
        Ok(()) => tracing::info!("event stats: restaurado {}", path.display()),
        Err(e) => tracing::warn!("event stats: restore falló ({}): {}", path.display(), e),
    }
}

/// Spawnea el thread de autosave una sola vez por proceso. Llama a
/// `export_stats_snapshot` (que ya pasa por `init()` → `EVENTS.get()`
/// ya inicializado — sin recursión).
fn spawn_stats_autosave(events: &Arc<SidecarEvents>) {
    let secs = autosave_interval_secs();
    if secs == 0 {
        return;
    }
    let stats = Arc::clone(&events.stats);
    static AUTOSAVE_ONCE: std::sync::Once = std::sync::Once::new();
    AUTOSAVE_ONCE.call_once(|| {
        let spawned = std::thread::Builder::new()
            .name("event-stats-autosave".to_string())
            .spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(secs));
                let snapshot = {
                    let guard = stats.read().unwrap_or_else(|e| e.into_inner());
                    stats_snapshot_json(&guard)
                };
                if let Err(e) = write_stats_file(&snapshot) {
                    tracing::warn!("event stats: autosave falló: {}", e);
                }
            });
        if spawned.is_err() {
            tracing::warn!("event stats: no se pudo spawnear thread de autosave");
        }
    });
}

/// Extraído de `export_stats_snapshot` para reusar en el thread de
/// autosave sin pasar por `init()` (que exige el lock de EVENTS).
fn stats_snapshot_json(stats: &EventStats) -> Value {
    let agents: serde_json::Map<String, Value> = stats
        .agents
        .iter()
        .map(|(name, s)| (name.clone(), agent_stats_to_json(s)))
        .collect();
    let repo_agents: serde_json::Map<String, Value> = stats
        .repo_agents
        .iter()
        .map(|((repo, agent), s)| {
            (format!("{}\u{1f}{}", repo, agent), agent_stats_to_json(s))
        })
        .collect();
    json!({
        "version": 1,
        "exported_at": chrono::Utc::now().to_rfc3339(),
        "total": stats.total,
        "by_event": stats.by_event,
        "by_repo": stats.by_repo,
        "agents": Value::Object(agents),
        "repo_agents": Value::Object(repo_agents),
        "recent": stats.recent.iter().collect::<Vec<&AgentEvent>>(),
    })
}

#[cfg(test)]
mod snapshot_tests {
    use super::*;

    #[test]
    fn export_restore_roundtrip_preserves_stats() {
        // Snapshot sintético con agente global + slice por repo +
        // calibración predictiva.
        let snapshot = json!({
            "version": 1,
            "total": 7,
            "by_event": {"agent.completed": 7},
            "by_repo": {"byebut-remix": 7},
            "agents": {
                "UnitTestAgent": {
                    "executions": 5,
                    "successes": 4,
                    "failures": 1,
                    "total_ms": 5000,
                    "last_ts": "2026-11-20T00:00:00Z",
                    "latencies_ms": [100, 200, 300],
                    "total_wall_ms": 9000,
                    "wall_latencies_ms": [1500, 1600],
                    "prediction": {
                        "samples": 2,
                        "score_sum": 1.6,
                        "actual_sum": 1.4,
                        "abs_err_sum": 0.4,
                    },
                },
            },
            "repo_agents": {
                "byebut-remix\u{1f}UnitTestAgent": {
                    "executions": 3,
                    "successes": 3,
                    "failures": 0,
                    "total_ms": 3000,
                    "last_ts": "2026-11-20T00:00:00Z",
                    "latencies_ms": [900, 1100],
                    "total_wall_ms": 0,
                    "wall_latencies_ms": [],
                    "prediction": {
                        "samples": 0,
                        "score_sum": 0.0,
                        "actual_sum": 0.0,
                        "abs_err_sum": 0.0,
                    },
                },
            },
            "recent": [],
        });

        restore_stats_snapshot(&snapshot).expect("restore ok");
        let out = export_stats_snapshot();

        assert_eq!(out["total"], json!(7));
        assert_eq!(out["agents"]["UnitTestAgent"]["executions"], json!(5));
        assert_eq!(
            out["agents"]["UnitTestAgent"]["latencies_ms"],
            json!([100, 200, 300])
        );
        assert_eq!(
            out["agents"]["UnitTestAgent"]["prediction"]["samples"],
            json!(2)
        );
        let repo_key = "byebut-remix\u{1f}UnitTestAgent";
        assert_eq!(
            out["repo_agents"][repo_key]["executions"],
            json!(3)
        );

        // La capacidad global y la scoped reflejan el restore.
        let global = capacity_snapshot();
        let row = global["agents"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["agent"] == "UnitTestAgent")
            .expect("agent row");
        assert_eq!(row["executions"], json!(5));
        assert_eq!(row["success_rate"], json!(0.8));
        assert_eq!(row["prediction"]["samples"], json!(2));

        let scoped = capacity_snapshot_for_repo("byebut-remix");
        assert_eq!(scoped["repo"], json!("byebut-remix"));
        let srow = scoped["agents"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["agent"] == "UnitTestAgent")
            .expect("scoped row");
        assert_eq!(srow["executions"], json!(3));
        assert_eq!(srow["repo"], json!("byebut-remix"));

        // Repo sin datos → lista vacía, no error.
        let empty = capacity_snapshot_for_repo("repo-inexistente");
        assert_eq!(empty["agents"].as_array().unwrap().len(), 0);
    }

    #[test]
    fn restore_rejects_malformed_snapshot() {
        assert!(restore_stats_snapshot(&json!({"version": 1})).is_err());
    }

    #[test]
    fn failure_scopes_and_outcome_gating() {
        // B2 / hechos relacionales: solo agent.completed y
        // agent.pending_approval son ejecuciones; agent.failed es la
        // notificación duplicada de la misma falla y verification.* /
        // handoff son lifecycle — ninguno debe mover executions/failures.
        let mut stats = EventStats::default();
        let mk = |event: &str, task: &str, success: Option<bool>, kind: Option<&str>| {
            let mut e = AgentEvent::new(event, "test");
            e.agent_name = Some("AgentX".into());
            e.task_id = Some(task.to_string());
            e.success = success;
            e.execution_time_ms = Some(10);
            if let Some(k) = kind {
                e.payload = json!({ "failure_kind": k });
            }
            e
        };

        stats.record(&mk("agent.completed", "t1", Some(true), None));
        stats.record(&mk("agent.completed", "t2", Some(false), Some("caller_error")));
        // Duplicado de t2 — no debe contar dos veces.
        stats.record(&mk("agent.failed", "t2b", Some(false), Some("caller_error")));
        // Lifecycle, no ejecución.
        stats.record(&mk("verification.rejected", "t3", Some(false), Some("agent_error")));
        stats.record(&mk("agent.pending_approval", "t4", None, None));

        let s = &stats.agents["AgentX"];
        assert_eq!(s.executions, 3, "completed x2 + pending_approval");
        assert_eq!(s.successes, 1);
        assert_eq!(s.failures, 1);
        assert_eq!(s.failure_scopes.get("caller_error"), Some(&1));
        // attributable = agent_error + unclassified = 0 → rate 1.0:
        // el caller_error no ensucia la salud del agente.
        assert_eq!(attributable_success_rate(s), Some(1.0));
        assert_eq!(decided_success_rate(s), Some(0.5));
    }

    #[test]
    fn agent_error_counts_as_attributable() {
        let mut stats = EventStats::default();
        let mut e = AgentEvent::new("agent.completed", "test");
        e.agent_name = Some("AgentY".into());
        e.task_id = Some("t1".into());
        e.success = Some(false);
        e.execution_time_ms = Some(10);
        e.payload = json!({ "failure_kind": "agent_error" });
        stats.record(&e);
        let s = &stats.agents["AgentY"];
        assert_eq!(attributable_failures(s), 1);
        assert_eq!(attributable_success_rate(s), Some(0.0));
        // Fallo sin failure_kind (evento remoto/legacy) → unclassified,
        // que también es atribuible por conservador.
        let mut e2 = AgentEvent::new("agent.completed", "test");
        e2.agent_name = Some("AgentY".into());
        e2.task_id = Some("t2".into());
        e2.success = Some(false);
        stats.record(&e2);
        let s = &stats.agents["AgentY"];
        assert_eq!(s.failure_scopes.get("unclassified"), Some(&1));
        assert_eq!(attributable_failures(s), 2);
    }
}
