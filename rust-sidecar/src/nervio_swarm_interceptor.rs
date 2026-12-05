//! NervioSwarmInterceptor — meta-coordinador fire-and-forget entre
//! `NervioBridge` y `SwarmOrchestrator`.
//!
//! NOTA DE RESTAURACIÓN (2026-11-11): el archivo original era gitignored
//! (`rust-sidecar/src/nervio_*.rs`) y se perdió antes del commit 1f3ab419.
//! Reconstruido 2026-11-12 sobre el crate `nervio` real: cada `AgentDecision`
//! se persiste como `EventKind::Custom("swarm:decision")` en `.nervio/events.jsonl`
//! (vía `NervioBridge::emit_event`), replayable y auditado por la médula.
//!
//! Detección de conflictos (2026-11-18): ventana deslizante en memoria de
//! decisiones recientes. Un conflicto real es cuando DOS agentes
//! distintos proponen la MISMA acción para el mismo tenant dentro de la
//! ventana — propuesta duplicada/contradictoria que la médula debe ver.
//! No hay targets de filesystem en `AgentDecision` (el swarm conductual
//! decide acciones de dispositivo/usuario, no paths): la señal honesta es
//! colisión tenant+acción entre roles distintos. `/api/swarm/nervio/conflicts`
//! consume `"conflict":true` de la nota.

use crate::nervio_bridge::NervioBridge;
use crate::swarm::{AgentDecision, SwarmMessage, SwarmOrchestrator};
use nervio::{Event, EventKind};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

/// `from` canónico para eventos de decisión emitidos por el swarm.
const SWARM_CELL: &str = "hook:swarm";

/// Ventana de detección de conflictos: dos propuestas colisionantes dentro
/// de este lapso cuentan como concurrentes.
const CONFLICT_WINDOW_MS: u64 = 5 * 60 * 1000;
/// Cap de la ventana deslizante (memoria acotada).
const MAX_TRACKED: usize = 500;

/// Clave de colisión: tenant + acción propuesta. El rol queda fuera a
/// propósito — el conflicto ES entre roles distintos sobre la misma acción.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct CollisionKey {
    tenant_id: String,
    action: String,
}

struct TrackedDecision {
    key: CollisionKey,
    agent: String,
    ts_ms: u64,
}

/// Interceptor que envuelve al SwarmOrchestrator para auditoría Nervio.
pub struct NervioSwarmInterceptor {
    nervio: Arc<NervioBridge>,
    orchestrator: Arc<SwarmOrchestrator>,
    /// Ventana deslizante de decisiones recientes para detección de
    /// conflictos. `std::sync::Mutex` alcanza: las operaciones son O(n)
    /// sobre ≤500 entradas y el dispatch no es hot path.
    recent: Mutex<VecDeque<TrackedDecision>>,
}

impl NervioSwarmInterceptor {
    pub fn new(nervio: Arc<NervioBridge>, orchestrator: Arc<SwarmOrchestrator>) -> Self {
        Self {
            nervio,
            orchestrator,
            recent: Mutex::new(VecDeque::new()),
        }
    }

    /// Dispatch con auditoría: delega al orquestador y registra cada decisión
    /// como evento Nervio `swarm:decision` (fire-and-forget, no bloquea).
    pub async fn dispatch(&self, msg: SwarmMessage) -> Vec<AgentDecision> {
        let decisions = self.orchestrator.dispatch(msg).await;

        let now_ms = now_ms();
        for decision in &decisions {
            let conflict_with = self.check_conflict(decision, now_ms);
            let ev = decision_event(decision, conflict_with.as_ref());
            // Fire-and-forget: si Nervio no está disponible, el dispatch ya
            // ocurrió — solo se pierde la auditoría.
            let _ = self.nervio.emit_event(ev).await;
            self.track(decision, now_ms);
        }

        decisions
    }

    /// ¿Otro agente propuso la misma acción (mismo tenant) dentro de la
    /// ventana? Devuelve el rol conflictivo si existe.
    fn check_conflict(&self, d: &AgentDecision, now_ms: u64) -> Option<String> {
        let key = collision_key(d);
        let agent = d.agent_role.to_string();
        let recent = self.recent.lock().ok()?;
        recent
            .iter()
            .filter(|t| {
                t.key == key
                    && t.agent != agent
                    && now_ms.saturating_sub(t.ts_ms) <= CONFLICT_WINDOW_MS
            })
            .map(|t| t.agent.clone())
            .next()
    }

    fn track(&self, d: &AgentDecision, now_ms: u64) {
        let Ok(mut recent) = self.recent.lock() else {
            return;
        };
        // Poda por ventana antes de insertar.
        while let Some(front) = recent.front() {
            if now_ms.saturating_sub(front.ts_ms) > CONFLICT_WINDOW_MS {
                recent.pop_front();
            } else {
                break;
            }
        }
        recent.push_back(TrackedDecision {
            key: collision_key(d),
            agent: d.agent_role.to_string(),
            ts_ms: now_ms,
        });
        while recent.len() > MAX_TRACKED {
            recent.pop_front();
        }
    }
}

fn collision_key(d: &AgentDecision) -> CollisionKey {
    CollisionKey {
        tenant_id: d.tenant_id.clone(),
        action: d.action_proposed.clone(),
    }
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

/// Traduce un `AgentDecision` a un `nervio::Event` de auditoría.
/// La `note` lleva un JSON compacto con los campos que consume
/// `/api/swarm/nervio/conflicts` (`"conflict":true|false` + `conflict_with`).
fn decision_event(d: &AgentDecision, conflict_with: Option<&String>) -> Event {
    let conflict = conflict_with.is_some();
    let note = serde_json::json!({
        "decision_id": d.decision_id,
        "agent": d.agent_role.to_string(),
        "action": d.action_proposed,
        "confidence": d.confidence,
        "pending_approval": d.pending_approval,
        "conflict": conflict,
        "conflict_with": conflict_with,
        "conflict_window_ms": CONFLICT_WINDOW_MS,
    })
    .to_string();

    Event::new(SWARM_CELL, EventKind::Custom("swarm:decision".into()))
        .with_note(note)
        .with_task(d.decision_id.clone())
}
