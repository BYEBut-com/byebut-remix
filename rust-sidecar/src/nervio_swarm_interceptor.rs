//! NervioSwarmInterceptor — meta-coordinador fire-and-forget entre
//! `NervioBridge` y `SwarmOrchestrator`.
//!
//! NOTA DE RESTAURACIÓN (2026-11-11): el archivo original era gitignored
//! (`rust-sidecar/src/nervio_*.rs`) y se perdió antes del commit 1f3ab419.
//! Reconstruido 2026-11-12 sobre el crate `nervio` real: cada `AgentDecision`
//! se persiste como `EventKind::Custom("swarm:decision")` en `.nervio/events.jsonl`
//! (vía `NervioBridge::emit_event`), replayable y auditado por la médula.
//!
//! TODO: el `NervioConflictPredictor` original se perdió con el archivo
//! gitignored. Hoy `conflict` se reporta como `false` en la nota del evento;
//! cuando se reescriba un predictor real (ej. solapamiento de paths entre
//! decisiones concurrentes del mismo correlation_id), hay que poblar ese
//! campo — `/api/swarm/nervio/conflicts` ya lo consume.

use crate::nervio_bridge::NervioBridge;
use crate::swarm::{AgentDecision, SwarmMessage, SwarmOrchestrator};
use nervio::{Event, EventKind};
use std::sync::Arc;

/// `from` canónico para eventos de decisión emitidos por el swarm.
const SWARM_CELL: &str = "hook:swarm";

/// Interceptor que envuelve al SwarmOrchestrator para auditoría Nervio.
pub struct NervioSwarmInterceptor {
    nervio: Arc<NervioBridge>,
    orchestrator: Arc<SwarmOrchestrator>,
}

impl NervioSwarmInterceptor {
    pub fn new(nervio: Arc<NervioBridge>, orchestrator: Arc<SwarmOrchestrator>) -> Self {
        Self {
            nervio,
            orchestrator,
        }
    }

    /// Dispatch con auditoría: delega al orquestador y registra cada decisión
    /// como evento Nervio `swarm:decision` (fire-and-forget, no bloquea).
    pub async fn dispatch(&self, msg: SwarmMessage) -> Vec<AgentDecision> {
        let decisions = self.orchestrator.dispatch(msg).await;

        for decision in &decisions {
            let ev = decision_event(decision);
            // Fire-and-forget: si Nervio no está disponible, el dispatch ya
            // ocurrió — solo se pierde la auditoría.
            let _ = self.nervio.emit_event(ev).await;
        }

        decisions
    }
}

/// Traduce un `AgentDecision` a un `nervio::Event` de auditoría.
/// La `note` lleva un JSON compacto con los campos que consume
/// `/api/swarm/nervio/conflicts` (`"conflict":true|false`).
fn decision_event(d: &AgentDecision) -> Event {
    let note = serde_json::json!({
        "decision_id": d.decision_id,
        "agent": d.agent_role.to_string(),
        "action": d.action_proposed,
        "confidence": d.confidence,
        "pending_approval": d.pending_approval,
        // TODO(nervio-conflict-predictor): poblar con detección real.
        "conflict": false,
    })
    .to_string();

    Event::new(SWARM_CELL, EventKind::Custom("swarm:decision".into()))
        .with_note(note)
        .with_task(d.decision_id.clone())
}
