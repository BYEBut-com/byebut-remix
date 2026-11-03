//! NEXUS Integration Module
//!
//! Integración con NEXUS Engine para balanceo de carga de agentes,
//! mesh routing y auto-healing.

use rust_shared_modules::nexus::{NexusEngine, NexusMeshReport, TaskRoutingDecision};
use std::sync::Mutex;

pub struct NexusIntegration {
    engine: Mutex<NexusEngine>,
}

impl NexusIntegration {
    pub fn new() -> Self {
        Self {
            engine: Mutex::new(NexusEngine::new()),
        }
    }

    pub fn route_task(&self, task_id: &str, required_capability: &str) -> Option<TaskRoutingDecision> {
        let engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("NexusIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.route_task(task_id, required_capability)
    }

    pub fn audit_mesh(&self, current_time_ms: u64) -> NexusMeshReport {
        let mut engine = match self.engine.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("NexusIntegration Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        engine.audit_mesh(current_time_ms)
    }
}

impl Default for NexusIntegration {
    fn default() -> Self {
        Self::new()
    }
}