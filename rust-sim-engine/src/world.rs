//! Estado del mundo y diff entre universos (spec §2.4).
//!
//! `WorldState.state_blob` es OPACO para el core — lo serializa el bridge.
//! El core solo lo guarda, lo clona en forks y lo compara en diffs.

use serde::{Deserialize, Serialize};

use crate::types::{EntityId, SimTime, SnapshotId, UniverseId};

/// Estado de una realidad en un instante dado.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WorldState {
    pub universe_id: UniverseId,
    pub parent_snapshot: Option<SnapshotId>,
    pub time: SimTime,
    /// Estado serializado del sistema acoplado (vía bridge). Opaco.
    pub state_blob: Vec<u8>,
    /// Contador de mutaciones aplicadas (monótono por universo).
    pub revision: u64,
}

/// Divergencia entre dos realidades al mismo `at_time`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UniverseDiff {
    pub universe_a: UniverseId,
    pub universe_b: UniverseId,
    pub at_time: SimTime,
    /// Entidades cuyo estado difiere — v1 no puede descomponer el blob
    /// opaco, queda vacío; fase 2 con entidades de dominio lo completa.
    pub changed_entities: Vec<EntityId>,
    /// Resumen legible: "state_equal" | "state_diverged" + métricas.
    pub summary: String,
}
