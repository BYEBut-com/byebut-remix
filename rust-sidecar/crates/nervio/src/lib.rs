//! Nervio - Sistema Nervioso Central para coordinación multi-agente biológica
//!
//! Implementa la metáfora biológica del sistema nervioso para coordinar
//! agentes distribuidos de forma adaptativa y autorregulativa.
//!
//! Arquitectura: cuerpo en disco (`.nervio/`), médula determinista
//! (`medulla::tick`), eventos tipados (`events.jsonl`), kill switch,
//! commitments y handoff. Cero red, cero LLM en el reflejo, replayable.

use std::fmt;

/// Error del crate. Los callers del sidecar solo loguean (fire-and-forget).
#[derive(Debug)]
pub struct Error(pub String);

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl std::error::Error for Error {}

impl From<String> for Error {
    fn from(s: String) -> Self {
        Error(s)
    }
}
impl From<&str> for Error {
    fn from(s: &str) -> Self {
        Error(s.to_string())
    }
}
impl From<std::io::Error> for Error {
    fn from(e: std::io::Error) -> Self {
        Error(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;

/// Atajo para `Err(Error(...))` en early-returns.
pub fn err<T>(msg: impl Into<String>) -> Result<T> {
    Err(Error(msg.into()))
}

mod body;
mod commitment;
mod config;
mod coupling;
#[allow(dead_code)]
mod directory; // scaffold original; paths::NervioDir es el canónico
mod event;
mod event_chain;
mod graph;
pub mod handoff;
mod hashchain;
pub mod ids;
pub mod init;
mod kill;
pub mod medulla;
mod paths;
mod reflex;
#[allow(dead_code)]
mod scout; // scaffold original; sin consumidores todavía
mod system;
pub mod swarm_tick;
pub mod time;
mod val;

#[cfg(test)]
mod tests;

pub use body::{Body, CellVital, DeviceVital};
pub use commitment::{paths_overlap, CommitState, Commitment, CommitmentLedger};
pub use config::{default_cells, NervioConfig};
pub use coupling::{classify, Coupling, CouplingReport};
pub use event::{Event, EventKind};
pub use event_chain::verify_events;
pub use graph::{Graph, Node, Status};
pub use init::{init_at, InitOpts};
pub use kill::{KillEvent, KillSwitch};
pub use medulla::{append_decisions, gate_done, render_decisions_md, tick, TickInput, TickResult};
pub use paths::NervioDir;
pub use reflex::{Decision, GrowthMove, Reflex};
pub use system::System;
pub use swarm_tick::{emit_tick, record_ack, status as swarm_status};
pub use val::Val;
