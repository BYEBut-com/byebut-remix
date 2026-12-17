//! Event backbone compartido — pub/sub sobre Redis Streams para los sidecars.
//!
//! Hasta 2026-11-15 el único bus existente era `publish_agent_event` en
//! `rust-autonomous-sidecar/src/main.rs`: XADD fire-and-forget a
//! `byebut:agent_events` por cada ejecución de agente. Era write-only —
//! nadie consumía el stream. Este módulo generaliza ese mecanismo:
//!
//! - [`AgentEvent`]: envelope único (event, source, task_id, agent_name,
//!   task_type, success, execution_time_ms, payload, timestamp).
//! - [`publish`]: XADD al stream `BYEBUT_EVENTS_STREAM` (default
//!   `byebut:agent_events` — mismo stream histórico, campos retro-
//!   compatibles más `source` y `payload`).
//! - [`EventHub`]: dispatcher in-process (subscribe/dispatch, wildcard `*`).
//! - [`spawn_redis_consumer`]: XREAD BLOCK sobre el stream → dispatch al hub.
//!   Cada proceso que quiera reaccionar a eventos levanta su propio consumer.
//!
//! Diseño: Redis es un sink de observabilidad, nunca dependencia del path
//! crítico. `publish` es fire-and-forget (timeout 5s); el consumer reconecta
//! con backoff ante errores. Sin `REDIS_URL` el publish es no-op y el hub
//! in-process sigue funcionando.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

/// Envelope de evento del bus. `payload` lleva datos específicos del evento
/// (serializado como JSON string en el stream para mantener campos planos).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentEvent {
    /// Tipo de evento: "agent.completed", "agent.failed", "observability.alert", ...
    pub event: String,
    /// Servicio/agente que publica (p.ej. "rust-autonomous-sidecar", "ObservabilityAgent").
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub task_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub agent_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub task_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub success: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub execution_time_ms: Option<u64>,
    /// Wall clock total del request (orquestador + routing + hooks +
    /// agente). Distinto de execution_time_ms (solo el agente) — la
    /// diferencia es overhead de plataforma medido, no estimado.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wall_time_ms: Option<u64>,
    /// Repo/workspace que originó el trabajo (namespacing multi-repo:
    /// `byebut-remix`, `ssgrok-workspace`, ...). `None` = evento de
    /// infraestructura no asociado a un repo.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repo: Option<String>,
    #[serde(default)]
    pub payload: serde_json::Value,
    /// RFC3339 UTC.
    pub timestamp: String,
}

impl AgentEvent {
    pub fn new(event: &str, source: &str) -> Self {
        Self {
            event: event.to_string(),
            source: source.to_string(),
            task_id: None,
            agent_name: None,
            task_type: None,
            success: None,
            execution_time_ms: None,
            wall_time_ms: None,
            repo: None,
            payload: serde_json::Value::Null,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Setea el repo/workspace de origen (nombre ya sanitizado por el caller).
    pub fn with_repo(mut self, repo: &str) -> Self {
        if let Some(r) = crate::learning::sanitize_repo(repo) {
            self.repo = Some(r);
        }
        self
    }

    pub fn agent_completed(
        source: &str,
        task_id: &str,
        agent_name: &str,
        task_type: &str,
        success: bool,
        execution_time_ms: u64,
    ) -> Self {
        let mut ev = Self::new("agent.completed", source);
        ev.task_id = Some(task_id.to_string());
        ev.agent_name = Some(agent_name.to_string());
        ev.task_type = Some(task_type.to_string());
        ev.success = Some(success);
        ev.execution_time_ms = Some(execution_time_ms);
        ev
    }

    /// Igual que `agent_completed` pero con wall clock total medido
    /// en el endpoint HTTP (incluye routing/hooks/overhead).
    #[allow(clippy::too_many_arguments)]
    pub fn agent_completed_with_wall(
        source: &str,
        task_id: &str,
        agent_name: &str,
        task_type: &str,
        success: bool,
        execution_time_ms: u64,
        wall_time_ms: u64,
    ) -> Self {
        let mut ev = Self::agent_completed(
            source,
            task_id,
            agent_name,
            task_type,
            success,
            execution_time_ms,
        );
        ev.wall_time_ms = Some(wall_time_ms);
        ev
    }
}

/// Nombre del stream. `BYEBUT_EVENTS_STREAM` permite aislar entornos
/// (p.ej. `byebut:agent_events:staging`). Default: el stream histórico.
pub fn stream_name() -> String {
    std::env::var("BYEBUT_EVENTS_STREAM")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "byebut:agent_events".to_string())
}

pub mod outbox;

/// XADD del evento al stream. No reintenta ni propaga errores de conexión:
/// devuelve `Err` solo para que el caller loguee — el publish nunca debe
/// romper el path que lo invoca (los callers lo spawnean fire-and-forget).
/// Si el XADD falla, el evento se encola en el outbox durable local
/// (`outbox.rs`) y un drainer lo reintenta — at-least-once.
pub async fn publish(redis_url: &str, event: &AgentEvent) -> anyhow::Result<String> {
    match publish_raw(redis_url, event).await {
        Ok(id) => Ok(id),
        Err(e) => {
            outbox::enqueue(event).await;
            Err(e)
        }
    }
}

/// XADD puro sin outbox — lo usa el drainer para no re-encolar en bucle.
pub(crate) async fn publish_raw(redis_url: &str, event: &AgentEvent) -> anyhow::Result<String> {
    let payload_str = serde_json::to_string(&event.payload).unwrap_or_else(|_| "null".to_string());
    let fields: Vec<(String, String)> = vec![
        ("event".into(), event.event.clone()),
        ("source".into(), event.source.clone()),
        ("task_id".into(), event.task_id.clone().unwrap_or_default()),
        (
            "agent_name".into(),
            event.agent_name.clone().unwrap_or_default(),
        ),
        (
            "task_type".into(),
            event.task_type.clone().unwrap_or_default(),
        ),
        (
            "success".into(),
            event.success.map(|s| s.to_string()).unwrap_or_default(),
        ),
        (
            "execution_time_ms".into(),
            event
                .execution_time_ms
                .map(|ms| ms.to_string())
                .unwrap_or_default(),
        ),
        (
            "wall_time_ms".into(),
            event
                .wall_time_ms
                .map(|ms| ms.to_string())
                .unwrap_or_default(),
        ),
        ("repo".into(), event.repo.clone().unwrap_or_default()),
        ("payload".into(), payload_str),
        ("timestamp".into(), event.timestamp.clone()),
    ];

    let client = redis::Client::open(redis_url)?;
    let mut con = client.get_multiplexed_async_connection().await?;
    let mut cmd = redis::cmd("XADD");
    cmd.arg(stream_name()).arg("*");
    for (k, v) in &fields {
        cmd.arg(k).arg(v);
    }
    let id: String = cmd.query_async(&mut con).await?;
    Ok(id)
}

/// Handler síncrono de eventos. Debe ser barato (actualizar contadores,
/// encolar trabajo); el trabajo pesado va en `tokio::spawn` dentro del handler.
pub type EventHandler = Arc<dyn Fn(&AgentEvent) + Send + Sync>;

/// Dispatcher in-process: suscriptores por nombre de evento exacto más
/// wildcard `"*"`. No hay cola ni persistencia — es el bus local del proceso.
#[derive(Default)]
pub struct EventHub {
    handlers: std::sync::RwLock<HashMap<String, Vec<EventHandler>>>,
}

impl EventHub {
    pub fn new() -> Self {
        Self::default()
    }

    /// Suscribe un handler. `event == "*"` recibe todos los eventos.
    pub fn subscribe(&self, event: &str, handler: EventHandler) {
        let mut handlers = self.handlers.write().expect("self.handlers.write() must succeed");
        handlers.entry(event.to_string()).or_default().push(handler);
    }

    pub fn handler_count(&self) -> usize {
        self.handlers.read().expect("self.handlers.read() must succeed").values().map(Vec::len).sum()
    }

    /// Dispatch sincrónico. Un handler que paniquea no tumba a los demás.
    pub fn dispatch(&self, event: &AgentEvent) {
        let handlers = self.handlers.read().expect("self.handlers.read() must succeed");
        let mut matched: Vec<&EventHandler> = Vec::new();
        if let Some(wildcard) = handlers.get("*") {
            matched.extend(wildcard.iter());
        }
        if let Some(specific) = handlers.get(event.event.as_str()) {
            matched.extend(specific.iter());
        }
        for handler in matched {
            let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| handler(event)));
            if result.is_err() {
                tracing::warn!("event handler panicked for event '{}'", event.event);
            }
        }
    }
}

/// Parsea la respuesta de XREAD (Value::Bulk de streams → entries).
/// Tolerante: campos faltantes quedan vacíos, `payload` no-JSON → Null.
/// OJO: redis 0.25 usa la API vieja de Value — `Bulk` = array,
/// `Data` = bulk string, `Status` = simple string.
fn parse_xread(value: &redis::Value) -> Vec<(String, AgentEvent)> {
    let mut out = Vec::new();
    let redis::Value::Bulk(streams) = value else {
        return out;
    };
    for stream in streams {
        let redis::Value::Bulk(pair) = stream else {
            continue;
        };
        if pair.len() < 2 {
            continue;
        }
        let redis::Value::Bulk(entries) = &pair[1] else {
            continue;
        };
        for entry in entries {
            let redis::Value::Bulk(parts) = entry else {
                continue;
            };
            if parts.len() < 2 {
                continue;
            }
            let id = redis_value_to_string(&parts[0]);
            let fields = match &parts[1] {
                redis::Value::Bulk(items) => {
                    items.iter().map(redis_value_to_string).collect::<Vec<_>>()
                }
                _ => Vec::new(),
            };
            out.push((id, event_from_fields(&fields)));
        }
    }
    out
}

fn redis_value_to_string(v: &redis::Value) -> String {
    match v {
        redis::Value::Data(bytes) => String::from_utf8_lossy(bytes).to_string(),
        redis::Value::Status(s) => s.clone(),
        redis::Value::Int(n) => n.to_string(),
        redis::Value::Okay => "OK".to_string(),
        _ => String::new(),
    }
}

/// Campos planos alternados k/v → AgentEvent.
fn event_from_fields(fields: &[String]) -> AgentEvent {
    let mut map = HashMap::new();
    for chunk in fields.chunks(2) {
        if chunk.len() == 2 {
            map.insert(chunk[0].clone(), chunk[1].clone());
        }
    }
    let get = |k: &str| map.get(k).cloned().unwrap_or_default();
    let opt = |k: &str| {
        let v = get(k);
        if v.is_empty() {
            None
        } else {
            Some(v)
        }
    };
    let payload = get("payload");
    AgentEvent {
        event: get("event"),
        source: get("source"),
        task_id: opt("task_id"),
        agent_name: opt("agent_name"),
        task_type: opt("task_type"),
        success: opt("success").map(|s| s == "true" || s == "1"),
        execution_time_ms: opt("execution_time_ms").and_then(|s| s.parse().ok()),
        wall_time_ms: opt("wall_time_ms").and_then(|s| s.parse().ok()),
        repo: opt("repo").and_then(|r| crate::learning::sanitize_repo(&r)),
        payload: if payload.is_empty() || payload == "null" {
            serde_json::Value::Null
        } else {
            serde_json::from_str(&payload).unwrap_or(serde_json::Value::Null)
        },
        timestamp: {
            let ts = get("timestamp");
            if ts.is_empty() {
                chrono::Utc::now().to_rfc3339()
            } else {
                ts
            }
        },
    }
}

/// Consumer Redis → EventHub. XREAD BLOCK 5s en loop; ante error de conexión
/// reintenta con backoff exponencial (1s → 30s cap). `from_id`: "$" = solo
/// eventos nuevos (default), "0" = replay completo, o un ID puntual.
/// `BYEBUT_EVENTS_CONSUMER=off|0|false` desactiva (el caller igual puede
/// no invocarlo — el check está acá para consumidores genéricos).
pub fn spawn_redis_consumer(redis_url: String, hub: Arc<EventHub>) {
    if std::env::var("BYEBUT_EVENTS_CONSUMER")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(false)
    {
        tracing::info!("event consumer disabled via BYEBUT_EVENTS_CONSUMER");
        return;
    }
    // Sin runtime Tokio (tests sync, bins) tokio::spawn paniquea — el
    // dispatch local del hub sigue; el consumer Redis simplemente no corre.
    if tokio::runtime::Handle::try_current().is_err() {
        tracing::warn!("event consumer: sin runtime Tokio — omitido (contexto sync)");
        return;
    }
    let from_id = std::env::var("BYEBUT_EVENTS_FROM").unwrap_or_else(|_| "$".to_string());
    let stream = stream_name();

    tokio::spawn(async move {
        let mut last_id = from_id;
        let mut backoff_secs: u64 = 1;
        loop {
            let result = tokio::time::timeout(
                std::time::Duration::from_secs(15),
                consume_once(&redis_url, &stream, &last_id, &hub),
            )
            .await;
            match result {
                Ok(Ok(new_id)) => {
                    if let Some(id) = new_id {
                        last_id = id;
                    }
                    backoff_secs = 1;
                }
                Ok(Err(e)) => {
                    tracing::warn!("event consumer error (retry in {}s): {}", backoff_secs, e);
                    tokio::time::sleep(std::time::Duration::from_secs(backoff_secs)).await;
                    backoff_secs = (backoff_secs * 2).min(30);
                }
                Err(_) => {
                    tracing::warn!("event consumer timeout (retry in {}s)", backoff_secs);
                    tokio::time::sleep(std::time::Duration::from_secs(backoff_secs)).await;
                    backoff_secs = (backoff_secs * 2).min(30);
                }
            }
        }
    });
}

/// Una iteración de XREAD BLOCK. Devuelve el último ID visto si hubo eventos.
async fn consume_once(
    redis_url: &str,
    stream: &str,
    last_id: &str,
    hub: &EventHub,
) -> anyhow::Result<Option<String>> {
    let client = redis::Client::open(redis_url)?;
    let mut con = client.get_multiplexed_async_connection().await?;
    let value: redis::Value = redis::cmd("XREAD")
        .arg("BLOCK")
        .arg(5000u64)
        .arg("COUNT")
        .arg(100u64)
        .arg("STREAMS")
        .arg(stream)
        .arg(last_id)
        .query_async(&mut con)
        .await?;

    let events = parse_xread(&value);
    let mut newest: Option<String> = None;
    for (id, event) in events {
        newest = Some(id);
        hub.dispatch(&event);
    }
    Ok(newest)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agent_completed_event_has_expected_fields() {
        let ev = AgentEvent::agent_completed(
            "test-source",
            "task-1",
            "AutoRepairAgent",
            "auto_repair",
            true,
            42,
        );
        assert_eq!(ev.event, "agent.completed");
        assert_eq!(ev.agent_name.as_deref(), Some("AutoRepairAgent"));
        assert_eq!(ev.success, Some(true));
        assert_eq!(ev.execution_time_ms, Some(42));
    }

    #[test]
    fn event_from_fields_parses_flat_kv() {
        let fields = vec![
            "event".to_string(),
            "agent.completed".to_string(),
            "source".to_string(),
            "rust-autonomous-sidecar".to_string(),
            "task_id".to_string(),
            "t-1".to_string(),
            "agent_name".to_string(),
            "ObservabilityAgent".to_string(),
            "task_type".to_string(),
            "observability".to_string(),
            "success".to_string(),
            "false".to_string(),
            "execution_time_ms".to_string(),
            "123".to_string(),
            "payload".to_string(),
            "{\"k\":1}".to_string(),
            "timestamp".to_string(),
            "2026-11-15T00:00:00Z".to_string(),
        ];
        let ev = event_from_fields(&fields);
        assert_eq!(ev.event, "agent.completed");
        assert_eq!(ev.source, "rust-autonomous-sidecar");
        assert_eq!(ev.task_id.as_deref(), Some("t-1"));
        assert_eq!(ev.success, Some(false));
        assert_eq!(ev.execution_time_ms, Some(123));
        assert_eq!(ev.payload, serde_json::json!({"k": 1}));
        assert_eq!(ev.timestamp, "2026-11-15T00:00:00Z");
    }

    #[test]
    fn event_from_fields_tolerates_missing_and_bad_payload() {
        // Stream viejo (pre-bus): solo los campos del publish_agent_event
        // original, sin source/payload.
        let fields = vec![
            "event".to_string(),
            "agent.completed".to_string(),
            "task_id".to_string(),
            "t-9".to_string(),
            "agent_name".to_string(),
            "UnitTestAgent".to_string(),
            "task_type".to_string(),
            "unit".to_string(),
            "success".to_string(),
            "true".to_string(),
            "execution_time_ms".to_string(),
            "5".to_string(),
            "timestamp".to_string(),
            "2026-11-06T00:00:00Z".to_string(),
        ];
        let ev = event_from_fields(&fields);
        assert_eq!(ev.event, "agent.completed");
        assert_eq!(ev.source, "");
        assert_eq!(ev.payload, serde_json::Value::Null);
        assert_eq!(ev.success, Some(true));
        assert_eq!(ev.repo, None);
    }

    #[test]
    fn repo_field_roundtrips_through_flat_fields() {
        let mut ev = AgentEvent::agent_completed("s", "t", "a", "tt", true, 1);
        ev.repo = Some("ssgrok-workspace".to_string());
        let fields = vec![
            "event".to_string(),
            ev.event.clone(),
            "source".to_string(),
            ev.source.clone(),
            "repo".to_string(),
            ev.repo.clone().unwrap(),
            "timestamp".to_string(),
            ev.timestamp.clone(),
        ];
        let parsed = event_from_fields(&fields);
        assert_eq!(parsed.repo.as_deref(), Some("ssgrok-workspace"));

        // with_repo sanitiza y rechaza vacíos.
        let tagged = AgentEvent::new("e", "s").with_repo("SS Grok Workspace");
        assert_eq!(tagged.repo.as_deref(), Some("ss-grok-workspace"));
        let untagged = AgentEvent::new("e", "s").with_repo("   ");
        assert_eq!(untagged.repo, None);
    }

    #[test]
    fn hub_dispatches_wildcard_and_specific() {
        let hub = EventHub::new();
        let hits = Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
        let h1 = Arc::clone(&hits);
        hub.subscribe(
            "*",
            Arc::new(move |e| h1.lock().unwrap().push(format!("wild:{}", e.event))),
        );
        let h2 = Arc::clone(&hits);
        hub.subscribe(
            "agent.completed",
            Arc::new(move |e| h2.lock().unwrap().push(format!("spec:{}", e.event))),
        );

        let ev = AgentEvent::agent_completed("s", "t", "a", "tt", true, 1);
        hub.dispatch(&ev);
        let got = hits.lock().unwrap();
        assert_eq!(got.len(), 2);
        assert!(got.contains(&"wild:agent.completed".to_string()));
        assert!(got.contains(&"spec:agent.completed".to_string()));
    }
}
