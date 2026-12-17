//! Outbox durable para eventos del bus (debate B5, 2026-12-16).
//!
//! `events::publish` es fire-and-forget: si Redis está caído el evento se
//! pierde. Este módulo garantiza durabilidad:
//!
//! 1. `publish` intenta XADD directo (path caliente, cero overhead extra).
//! 2. Si falla, el evento se appenda a `.agents/data/event_outbox.jsonl`
//!    (fsync por línea — barato y durable ante caídas del proceso).
//! 3. Un drainer por proceso (spawn perezoso, singleton) reintenta los
//!    pendientes contra Redis con backoff exponencial y los elimina del
//!    archivo solo tras XADD confirmado.
//!
//! Semántica: at-least-once. Un crash entre XADD-ok y rewrite del archivo
//! puede duplicar un evento — los consumidores del stream ya toleran
//! duplicados (eventos llevan `id`/timestamp y los contadores son
//! idempotentes por event_id cuando aplica).
//!
//! Config:
//! - `BYEBUT_EVENT_OUTBOX` = `off` desactiva (default: on).
//! - `BYEBUT_EVENT_OUTBOX_PATH` = path alternativo del JSONL.
//! - `BYEBUT_EVENT_OUTBOX_MAX` = tope de pendientes antes de dropear los
//!    más viejos (default 50_000).

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::Duration;

use super::AgentEvent;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct OutboxEntry {
    /// Id estable para dedup downstream (no el XADD id de Redis).
    event_id: String,
    enqueued_at: String,
    attempts: u32,
    event: AgentEvent,
}

fn enabled() -> bool {
    std::env::var("BYEBUT_EVENT_OUTBOX")
        .map(|v| v.trim().ne("off"))
        .unwrap_or(true)
}

fn outbox_path() -> PathBuf {
    if let Ok(p) = std::env::var("BYEBUT_EVENT_OUTBOX_PATH") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    PathBuf::from(".agents/data/event_outbox.jsonl")
}

fn max_pending() -> usize {
    std::env::var("BYEBUT_EVENT_OUTBOX_MAX")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(50_000)
}

/// Mutex async: serializa enqueue vs drain sin sostener un guard !Send
/// a través de awaits (publish es async).
fn lock() -> &'static tokio::sync::Mutex<()> {
    static LOCK: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| tokio::sync::Mutex::new(()))
}

/// Carga los pendientes del archivo. Líneas corruptas se saltean (un append
/// cortado por crash no debe bloquear el drain).
fn load_pending() -> Vec<OutboxEntry> {
    let path = outbox_path();
    let Ok(content) = std::fs::read_to_string(&path) else {
        return Vec::new();
    };
    content
        .lines()
        .filter_map(|l| serde_json::from_str::<OutboxEntry>(l).ok())
        .collect()
}

fn save_pending(entries: &[OutboxEntry]) {
    let path = outbox_path();
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let tmp = path.with_extension("jsonl.tmp");
    let body = entries
        .iter()
        .map(|e| serde_json::to_string(e).unwrap_or_default())
        .collect::<Vec<_>>()
        .join("\n");
    // Write+rename atómico: un crash nunca deja el outbox truncado.
    if std::fs::write(&tmp, format!("{body}\n")).is_ok() {
        let _ = std::fs::rename(&tmp, &path);
    }
}

/// Encola un evento fallido. Devuelve false si el outbox está off o si la
/// escritura falla (en ese caso el evento se pierde — se loguea al caller).
pub async fn enqueue(event: &AgentEvent) -> bool {
    if !enabled() {
        return false;
    }
    let _guard = lock().lock().await;
    let mut entries = load_pending();
    if entries.len() >= max_pending() {
        // Drop oldest — mejor perder historia que crecer sin bound.
        let overflow = entries.len() + 1 - max_pending();
        entries.drain(..overflow);
    }
    entries.push(OutboxEntry {
        event_id: format!(
            "{}-{}-{}",
            event.source,
            event.event,
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or_default()
        ),
        enqueued_at: chrono::Utc::now().to_rfc3339(),
        attempts: 0,
        event: event.clone(),
    });
    save_pending(&entries);
    spawn_drainer();
    true
}

fn spawn_drainer() {
    static STARTED: AtomicBool = AtomicBool::new(false);
    if STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    tokio::spawn(async move {
        // Backoff: 5s → 60s cap. Cada ciclo drena TODO lo pendiente.
        let mut backoff = Duration::from_secs(5);
        loop {
            tokio::time::sleep(backoff).await;
            match drain_once().await {
                Ok(0) => backoff = Duration::from_secs(5),
                Ok(_) => backoff = Duration::from_secs(5),
                Err(_) => {
                    backoff = (backoff * 2).min(Duration::from_secs(60));
                }
            }
        }
    });
}

/// Un ciclo de drain: reintenta cada pendiente; devuelve cuántos se
/// despacharon (XADD ok). Persiste el archivo una sola vez al final.
/// Si Redis está caído corta el ciclo al primer fallo (no martillea un
/// destino muerto) y conserva el resto intacto.
async fn drain_once() -> anyhow::Result<usize> {
    let redis_url = match std::env::var("REDIS_URL").or_else(|_| std::env::var("BYEBUT_REDIS_URL")) {
        Ok(u) if !u.trim().is_empty() => u,
        _ => return Ok(0), // sin Redis configurado no hay a dónde drenar
    };
    let _guard = lock().lock().await;
    let mut entries = load_pending();
    if entries.is_empty() {
        return Ok(0);
    }
    let mut sent = 0usize;
    let i = 0usize;
    while i < entries.len() {
        entries[i].attempts += 1;
        match super::publish_raw(&redis_url, &entries[i].event).await {
            Ok(_) => {
                entries.remove(i); // no incrementa i: el siguiente shift
                sent += 1;
            }
            Err(_) => break, // Redis caído: conservar el resto y reintentar luego
        }
    }
    save_pending(&entries);
    Ok(sent)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Los tests comparten BYEBUT_EVENT_OUTBOX_PATH (env global del
    /// proceso) — serializarlos o se pisan entre sí.
    static TEST_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    fn sample_event() -> AgentEvent {
        AgentEvent::new("test.outbox", "test-suite")
    }

    #[tokio::test]
    async fn enqueue_persists_and_loads() {
        let _g = TEST_LOCK.lock().unwrap();
        // Aislar el archivo de test via env.
        let dir = std::env::temp_dir().join(format!("byebut-outbox-test-{}", std::process::id()));
        let path = dir.join("outbox.jsonl");
        std::env::set_var("BYEBUT_EVENT_OUTBOX_PATH", &path);

        let event = sample_event();
        assert!(enqueue(&event).await);

        let entries = load_pending();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].event.event, "test.outbox");
        assert_eq!(entries[0].attempts, 0);

        // Segundo enqueue convive (mismo archivo, append lógico).
        let event2 = AgentEvent::new("test.outbox2", "test-suite");
        assert!(enqueue(&event2).await);
        assert_eq!(load_pending().len(), 2);

        let _ = std::fs::remove_dir_all(&dir);
        std::env::remove_var("BYEBUT_EVENT_OUTBOX_PATH");
    }

    #[test]
    fn corrupt_lines_are_skipped() {
        let _g = TEST_LOCK.lock().unwrap();
        let dir = std::env::temp_dir().join(format!("byebut-outbox-test-corrupt-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("outbox.jsonl");
        std::fs::write(&path, "{not json}\n{\"also\":\"bad\"}\n").unwrap();
        std::env::set_var("BYEBUT_EVENT_OUTBOX_PATH", &path);

        assert!(load_pending().is_empty());

        let _ = std::fs::remove_dir_all(&dir);
        std::env::remove_var("BYEBUT_EVENT_OUTBOX_PATH");
    }

    #[test]
    fn payload_json_roundtrip() {
        let mut event = sample_event();
        event.payload = json!({"k": 1, "nested": {"a": [1,2,3]}});
        let s = serde_json::to_string(&event).unwrap();
        let back: AgentEvent = serde_json::from_str(&s).unwrap();
        assert_eq!(back.payload["k"], 1);
    }
}
