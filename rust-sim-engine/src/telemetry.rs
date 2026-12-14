//! Telemetría: traces, contadores e invariantes por universo (spec §2.7).
//!
//! Los invariantes son JUECES automáticos: el loop los evalúa después de
//! cada entrega y una violación es un hallazgo del reporte, no un bug.

use serde::{Deserialize, Serialize};

use crate::types::{EventId, SimTime, UniverseId};
use crate::world::WorldState;

/// Tipo de registro de trace.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TraceKind {
    Deliver,
    Drop,
    Throttle,
    Snapshot,
    Fork,
}

/// Una línea del registro de eventos de un universo.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TraceRecord {
    pub time: SimTime,
    pub kind: TraceKind,
    pub event_id: Option<EventId>,
    pub summary: String,
}

/// Violación de invariante detectada por el loop.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InvariantViolation {
    pub invariant_name: String,
    pub universe: UniverseId,
    pub time: SimTime,
    pub details: String,
}

/// Regla que no debe romperse nunca. `check` devuelve `Some(violation)`
/// cuando la detecta — `None` cuando el mundo la cumple (o no aplica).
/// `Send`: el loop de invariantes vive dentro del SimulationLoop, que
/// cruza threads en el consumidor async.
pub trait Invariant: Send {
    fn name(&self) -> &str;
    fn check(&self, time: SimTime, world: &WorldState) -> Option<InvariantViolation>;
}

/// Acumulador de telemetría por universo.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct UniverseTelemetry {
    pub traces: Vec<TraceRecord>,
    pub delivered_events: usize,
    pub dropped_events: usize,
    pub throttled_events: usize,
    pub violations: Vec<InvariantViolation>,
}

impl UniverseTelemetry {
    pub fn record_trace(&mut self, record: TraceRecord, max_traces: usize) {
        if self.traces.len() < max_traces {
            self.traces.push(record);
        }
        // más allá del cap solo cuentan los contadores — honesto, no panic
    }
}

/// Reporte final de una rama de escenario.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UniverseReport {
    pub universe: UniverseId,
    pub final_time: SimTime,
    pub revision: u64,
    pub delivered_events: usize,
    pub dropped_events: usize,
    pub throttled_events: usize,
    pub trace_count: usize,
    pub violations: Vec<InvariantViolation>,
}

/// Comparación estructurada entre dos realidades.
pub fn compare_reports(a: &UniverseReport, b: &UniverseReport) -> String {
    format!(
        "u{:?} vs u{:?}: delivered {} vs {}, dropped {} vs {}, violations {} vs {}",
        a.universe,
        b.universe,
        a.delivered_events,
        b.delivered_events,
        a.dropped_events,
        b.dropped_events,
        a.violations.len(),
        b.violations.len()
    )
}
