use thiserror::Error;

use crate::types::{SnapshotId, UniverseId};

/// Errores tipados del motor. Nunca panic por input del usuario.
#[derive(Debug, Error)]
pub enum SimError {
    #[error("universo {0:?} no existe")]
    UnknownUniverse(UniverseId),

    #[error("snapshot {0:?} no encontrado")]
    UnknownSnapshot(SnapshotId),

    #[error("límite excedido: {detail}")]
    LimitExceeded { detail: String },

    #[error("parámetros inválidos: {0}")]
    InvalidParams(&'static str),

    #[error("bridge error: {0}")]
    Bridge(String),

    #[error("entidad error: {0}")]
    Entity(String),
}

/// Límites duros del motor (espejo de docs/UNIVERSE_SIM_SPEC.md §7).
pub mod limits {
    /// Máximo de universos vivos en un solo SimulationLoop.
    pub const MAX_UNIVERSES: usize = 64;
    /// Máximo de eventos pendientes en la cola de un universo.
    pub const MAX_PENDING_EVENTS: usize = 100_000;
    /// Tamaño máximo del state_blob serializado por el bridge.
    pub const MAX_STATE_BLOB: usize = 1 << 20; // 1 MiB
    /// Cap de seguridad de steps totales por corrida de run_until.
    pub const MAX_TOTAL_STEPS: usize = 1_000_000;
    /// Máximo de trace records por universo (los contadores siguen sumando).
    pub const MAX_TRACE_RECORDS: usize = 100_000;
    /// Máximo de branches por ScenarioSpec.
    pub const MAX_BRANCHES: usize = MAX_UNIVERSES;
}
