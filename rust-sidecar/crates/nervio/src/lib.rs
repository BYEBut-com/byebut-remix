//! Nervio - Sistema Nervioso Central para coordinación multi-agente biológica
//!
//! Implementa la metáfora biológica del sistema nervioso para coordinar
//! agentes distribuidos de forma adaptativa y autorregulativa.

mod directory;
mod event;
mod graph;
mod scout;
mod system;

pub use directory::{NervioDir, NervioDirError};
pub use event::{Event, EventKind};
pub use graph::{Graph, Node, NodeStatus};
pub use scout::Scout;
pub use system::System;
