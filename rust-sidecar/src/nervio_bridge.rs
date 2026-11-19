//! NervioBridge — puente entre el monolito y el crate `nervio`
//! (sistema nervioso multi-agente: eventos, handoff, auditoría).
//!
//! Implementación real (2026-11-12): envuelve `nervio::System`, el cuerpo en
//! disco `.nervio/` (events.jsonl replayable, decisions.jsonl, handoff.md,
//! kill.json). Cero telemetría fake: cada `emit_*` persiste un `nervio::Event`
//! tipado y corre la médula determinista (`medulla::tick`, sin LLM).
//!
//! El `from` de los eventos del sidecar es `hook:sidecar`: el sidecar actúa
//! como hook de dispositivo/CI (los `hook:*` bypassean ownership en la
//! médula, ver `medulla::decide_write_intent`).

use nervio::{Event, EventKind, NervioDir, NervioConfig, System};
use serde_json::{json, Value};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

/// Errores del bridge (los callers solo loguean/warn — fire-and-forget).
#[derive(Debug)]
pub struct NervioBridgeError(pub String);

impl std::fmt::Display for NervioBridgeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl std::error::Error for NervioBridgeError {}

impl From<nervio::Error> for NervioBridgeError {
    fn from(e: nervio::Error) -> Self {
        NervioBridgeError(e.to_string())
    }
}

/// `from` canónico para eventos emitidos por el sidecar/monolito.
const SIDE_CAR_CELL: &str = "hook:sidecar";

/// Bridge de eventos Nervio sobre el crate `nervio`.
///
/// Estado: un único `System` (config + body + graph + commitments + kill
/// switch + events en memoria acotada a 10k, espejo de `events.jsonl`).
/// `System` no es `Sync`-shareable por valor, así que vive detrás de un
/// `tokio::sync::Mutex`; las operaciones son cortas (append + render).
pub struct NervioBridge {
    dir: NervioDir,
    system: Arc<tokio::sync::Mutex<Option<System>>>,
    initialized: Arc<AtomicBool>,
}

impl NervioBridge {
    pub fn new() -> Self {
        // Descubrí `.nervio/` caminado hacia arriba desde el cwd; si no hay,
        // caé al cwd (System::open tolera layout ausente y append_event crea
        // los dirs bajo demanda).
        let dir = NervioDir::discover(".").unwrap_or_else(|_| NervioDir::new("."));
        Self {
            dir,
            system: Arc::new(tokio::sync::Mutex::new(None)),
            initialized: Arc::new(AtomicBool::new(false)),
        }
    }

    /// Inicializa el bridge: asegura el layout `.nervio/` en disco y abre
    /// el `System` (carga config/graph/commitments/kill/events existentes).
    pub async fn init(&self) -> Result<(), NervioBridgeError> {
        self.open().await?;
        self.initialized.store(true, Ordering::SeqCst);
        Ok(())
    }

    /// Abre el `System` si todavía no está abierto. Idempotente.
    async fn open(&self) -> Result<(), NervioBridgeError> {
        let mut guard = self.system.lock().await;
        if guard.is_some() {
            return Ok(());
        }
        // Layout mínimo: dirs + archivos vacíos + kill.json armado.
        self.dir.ensure_layout()?;
        // Si no hay nervio.toml, persistí la config default para que el
        // próximo open no vuelva a caer en defaults implícitos.
        let cfg_path = self.dir.config_path();
        if !cfg_path.exists() {
            NervioConfig::default().save(&cfg_path)?;
        }
        let sys = System::open(self.dir.clone())?;
        *guard = Some(sys);
        Ok(())
    }

    /// Persiste un `nervio::Event` arbitrario y corre la médula.
    /// API pública para emisores que necesitan `EventKind::Custom` o notes
    /// estructuradas (ej. el interceptor swarm).
    pub async fn emit_event(&self, ev: Event) -> Result<(), NervioBridgeError> {
        self.emit_event_with_decisions(ev).await.map(|_| ())
    }

    /// Igual que `emit_event` pero devuelve las `Decision` de la médula —
    /// lo usa `POST /api/swarm/nervio/event` para que gates (ej. el
    /// nervio_hook del enjambre autónomo) puedan leer admit/reject.
    pub async fn emit_event_with_decisions(
        &self,
        ev: Event,
    ) -> Result<Vec<nervio::Decision>, NervioBridgeError> {
        self.open().await?;
        let mut guard = self.system.lock().await;
        let sys = guard
            .as_mut()
            .ok_or_else(|| NervioBridgeError("nervio system not open".into()))?;
        let decisions = sys.append_event(&ev)?;
        Ok(decisions)
    }

    /// Emite el evento de boot del sidecar.
    pub async fn emit_boot_event(&self) -> Result<(), NervioBridgeError> {
        self.emit_event(Event::new(SIDE_CAR_CELL, EventKind::Boot))
            .await
    }

    /// Emite un evento de ajuste (executor start/complete, tuning, etc.).
    /// `label` queda en `note` (ej. "executor-start:<id>").
    pub async fn emit_adjust_event(&self, label: String) -> Result<(), NervioBridgeError> {
        self.emit_event(
            Event::new(SIDE_CAR_CELL, EventKind::Adjust).with_note(label),
        )
        .await
    }

    /// Emite un evento de implementación con la lista de archivos tocados.
    pub async fn emit_implement_event(&self, paths: Vec<String>) -> Result<(), NervioBridgeError> {
        self.emit_event(
            Event::new(SIDE_CAR_CELL, EventKind::Implement).with_paths(paths),
        )
        .await
    }

    /// Estado resumido del handoff Nervio-Swarm.
    pub async fn get_handoff(&self) -> Value {
        let guard = self.system.lock().await;
        match guard.as_ref() {
            Some(sys) => {
                let last = sys.events.last();
                json!({
                    "status": "ok",
                    "root": sys.dir.root.display().to_string(),
                    "open_tasks": sys.graph.open_nodes().len(),
                    "last_event_ts": last.map(|e| e.ts.clone()),
                    "last_kind": last.map(|e| e.kind.as_str().to_string()),
                    "last_reflex": sys.body.last_reflex.clone(),
                    "kill_halted": sys.kill_switch.is_halted(),
                })
            }
            None => json!({
                "status": "uninitialized",
                "open_tasks": 0,
                "last_event_ts": Value::Null,
                "last_kind": Value::Null,
            }),
        }
    }

    /// Detalle extendido del handoff.
    pub async fn get_handoff_detail(&self) -> Value {
        let guard = self.system.lock().await;
        match guard.as_ref() {
            Some(sys) => json!({
                "status": "ok",
                "total_events": sys.events.len(),
                "handoff": json!({
                    "status": "ok",
                    "root": sys.dir.root.display().to_string(),
                    "open_tasks": sys.graph.open_nodes().len(),
                    "last_event_ts": sys.events.last().map(|e| e.ts.clone()),
                    "last_kind": sys.events.last().map(|e| e.kind.as_str().to_string()),
                    "last_reflex": sys.body.last_reflex.clone(),
                    "kill_halted": sys.kill_switch.is_halted(),
                }),
                "decisions_log": sys.dir.decision_log_path().display().to_string(),
                "handoff_md": sys.dir.handoff_path().display().to_string(),
            }),
            None => json!({
                "status": "uninitialized",
                "total_events": 0,
            }),
        }
    }

    /// Paths de los JSONL en disco para el agregador de métricas.
    /// Lectura directa — no requiere `System` abierto ni mutación.
    pub fn log_paths(&self) -> (std::path::PathBuf, std::path::PathBuf) {
        (self.dir.events_path(), self.dir.decision_log_path())
    }

    /// Últimos `limit` eventos, opcionalmente filtrados por `kind`
    /// (comparado contra `EventKind::as_str()`, ej. "implement",
    /// "swarm:decision" para `Custom`).
    pub async fn get_recent_events(&self, limit: usize, kind_filter: Option<&str>) -> Vec<Value> {
        let guard = self.system.lock().await;
        let Some(sys) = guard.as_ref() else {
            return Vec::new();
        };
        let filtered: Vec<Value> = sys
            .events
            .iter()
            .filter(|e| {
                kind_filter
                    .map(|k| e.kind.as_str() == k)
                    .unwrap_or(true)
            })
            .map(event_to_value)
            .collect();
        // Últimos `limit` en orden cronológico (como el stub).
        filtered
            .into_iter()
            .rev()
            .take(limit)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect()
    }

    /// Eventos dentro de un rango temporal para replay.
    /// `agent_filter` matchea contra `from` (la célula/hook emisora).
    pub async fn get_events_for_replay(
        &self,
        from_ts: Option<&str>,
        to_ts: Option<&str>,
        agent_filter: Option<&str>,
    ) -> Vec<Value> {
        let guard = self.system.lock().await;
        let Some(sys) = guard.as_ref() else {
            return Vec::new();
        };
        sys.events
            .iter()
            .filter(|e| {
                if let Some(agent) = agent_filter {
                    if e.from != agent {
                        return false;
                    }
                }
                if let Some(from) = from_ts {
                    if e.ts.as_str() < from {
                        return false;
                    }
                }
                if let Some(to) = to_ts {
                    if e.ts.as_str() > to {
                        return false;
                    }
                }
                true
            })
            .map(event_to_value)
            .collect()
    }
}

/// Serializa un `nervio::Event` al shape JSON que consumen los endpoints
/// `/api/swarm/nervio/*`. `kind` va como string plano (`as_str()`) para que
/// `kind_filter` funcione igual que antes; `agent` es alias de `from`.
fn event_to_value(ev: &Event) -> Value {
    json!({
        "id": ev.id,
        "ts": ev.ts,
        "from": ev.from,
        "agent": ev.from,
        "kind": ev.kind.as_str(),
        "task": ev.task,
        "paths": ev.paths,
        "units": ev.units,
        "note": ev.note,
    })
}

impl Default for NervioBridge {
    fn default() -> Self {
        Self::new()
    }
}
