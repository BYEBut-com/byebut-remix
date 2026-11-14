//! Eventos del sistema nervioso Nervio
//!
//! Representa señales neuronales que viajan a través del sistema.
//! Se persisten en `.nervio/events.jsonl` (un JSON por línea, replayable).

use chrono::Utc;
use serde::{Deserialize, Serialize};

/// Tipo de evento neuronal. La médula (`medulla::tick`) es determinista:
/// mismo `EventKind` + mismo estado → mismo `Reflex`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum EventKind {
    /// Arranque del sistema / sidecar.
    Boot,
    /// Intención de escritura: la célula declara paths antes de tocar.
    WriteIntent,
    /// Implementación completada sobre paths concretos.
    Implement,
    /// Ajuste de configuración o estado.
    Adjust,
    /// Una célula terminó un slice de tarea.
    CellDone,
    /// Commit / release de un commitment.
    Commit,
    /// Resultado de verify/test.
    Test,
    /// Una célula pide consenso a la médula.
    CellAsk,
    /// Override humano registrado (no interpretado).
    Override,
    /// Señal de crecimiento / predicción.
    Growth,
    /// Pulso periódico del sistema.
    Pulse,
    /// Evento custom con string libre (ej. "swarm:decision").
    Custom(String),
}

impl EventKind {
    pub fn as_str(&self) -> &str {
        match self {
            EventKind::Boot => "boot",
            EventKind::WriteIntent => "write_intent",
            EventKind::Implement => "implement",
            EventKind::Adjust => "adjust",
            EventKind::CellDone => "cell_done",
            EventKind::Commit => "commit",
            EventKind::Test => "test",
            EventKind::CellAsk => "cell_ask",
            EventKind::Override => "override",
            EventKind::Growth => "growth",
            EventKind::Pulse => "pulse",
            EventKind::Custom(s) => s,
        }
    }
}

/// Evento neuronal individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    pub id: String,
    pub ts: String, // Timestamp RFC3339
    pub from: String,
    pub kind: EventKind,
    pub task: Option<String>,
    pub paths: Vec<String>,
    pub units: Vec<String>,
    pub note: Option<String>,
}

impl Event {
    /// Crear un nuevo evento neuronal
    pub fn new(from: impl Into<String>, kind: EventKind) -> Self {
        let now = Utc::now().to_rfc3339();
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            ts: now,
            from: from.into(),
            kind,
            task: None,
            paths: vec![],
            units: vec![],
            note: None,
        }
    }

    /// Agregar paths asociados al evento
    pub fn with_paths(mut self, paths: Vec<String>) -> Self {
        self.paths = paths;
        self
    }

    /// Agregar units asociados al evento
    pub fn with_units(mut self, units: Vec<String>) -> Self {
        self.units = units;
        self
    }

    /// Agregar nota al evento
    pub fn with_note(mut self, note: impl Into<String>) -> Self {
        self.note = Some(note.into());
        self
    }

    /// Agregar task ID al evento
    pub fn with_task(mut self, task: impl Into<String>) -> Self {
        self.task = Some(task.into());
        self
    }
}
