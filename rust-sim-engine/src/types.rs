//! Vocabulario del mundo: IDs fuertemente tipados, payloads y eventos.
//!
//! Regla de orden (spec §2.1): los eventos se ordenan por `(at, id)` —
//! `EventId` desempata timestamps iguales para que la cola sea determinista.

use serde::{Deserialize, Serialize};

/// Tiempo lógico virtual en ticks. NO es wall-clock ni epoch.
pub type SimTime = u64;

/// Semilla maestra de un escenario/ley.
pub type Seed = u64;

macro_rules! sim_id {
    ($name:ident) => {
        #[derive(
            Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
        )]
        pub struct $name(pub u64);

        impl $name {
            pub const fn new(v: u64) -> Self {
                Self(v)
            }
            pub const fn raw(self) -> u64 {
                self.0
            }
        }
    };
}

sim_id!(UniverseId);
sim_id!(SnapshotId);
sim_id!(EntityId);
sim_id!(EventId);

/// Contenido de un evento. `data` es opaco para el core — la semántica la
/// pone el bridge/entidad que lo recibe.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Payload {
    /// Mensaje o estímulo entre entidades o desde el exterior.
    Message { topic: String, data: Vec<u8> },
    /// Acción de dominio serializada.
    Command { name: String, data: Vec<u8> },
    /// Señal del entorno: "link_down", "node_crash", "heal_partition",
    /// "go_offline", "go_online", "saturate_resources", etc.
    EnvironmentSignal { kind: String, detail: String },
}

/// Evento del mundo. `id` lo asigna el loop (o el bridge para follow-ups
/// propios, que el loop renumera — ver engine.rs).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SimEvent {
    pub id: EventId,
    pub at: SimTime,
    pub universe: UniverseId,
    pub source: Option<EntityId>,
    pub target: Option<EntityId>,
    pub payload: Payload,
}

impl SimEvent {
    /// Constructor ergonómico para eventos scriptados (id=0 → el loop asigna).
    pub fn scripted(
        at: SimTime,
        universe: UniverseId,
        source: Option<EntityId>,
        target: Option<EntityId>,
        payload: Payload,
    ) -> Self {
        Self {
            id: EventId(0),
            at,
            universe,
            source,
            target,
            payload,
        }
    }
}
