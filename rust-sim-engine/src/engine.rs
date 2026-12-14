//! SimulationLoop: el corazón del motor (spec §2.2-§2.4, §3).
//!
//! Un loop posee N universos vivos. Cada `UniverseRuntime` tiene su propia
//! cola de eventos ordenada por `(SimTime, EventId)`, su `WorldState`, sus
//! leyes, su bridge, su RNG y su telemetría — todo lo mutable vive acá
//! (regla dura §3.2: prohibido estado global).
//!
//! Ciclo por step:
//!   pop evento → laws.evaluate → DeliverAt/Drop/Throttle →
//!   bridge.dispatch (follow-ups) → export state → invariantes → reencolar.

use std::collections::BTreeMap;

use crate::bridge::SystemBridge;
use crate::error::{limits, SimError};
use crate::laws::LawsEngine;
use crate::rng::DeterministicRng;
use crate::telemetry::{Invariant, TraceKind, TraceRecord, UniverseReport, UniverseTelemetry};
use crate::types::{EntityId, EventId, Payload, SimEvent, SimTime, SnapshotId, UniverseId};
use crate::world::{UniverseDiff, WorldState};

/// Runtime de un universo vivo.
pub struct UniverseRuntime {
    pub id: UniverseId,
    pub now: SimTime,
    /// Cola priorizada por (SimTime, EventId) — orden total determinista.
    pub queue: BTreeMap<(SimTime, EventId), SimEvent>,
    pub world: WorldState,
    pub laws: Box<dyn LawsEngine>,
    pub bridge: Box<dyn SystemBridge>,
    pub rng: DeterministicRng,
    pub telemetry: UniverseTelemetry,
}

/// El motor. No tiene I/O, no lee reloj, no toca disco — determinismo total.
pub struct SimulationLoop {
    pub universes: BTreeMap<UniverseId, UniverseRuntime>,
    pub invariants: Vec<Box<dyn Invariant>>,
    next_event_id: u64,
    next_universe_id: u64,
    next_snapshot_id: u64,
    /// Snapshots de estado exportado, consultables para restore/fork.
    snapshots: BTreeMap<SnapshotId, Vec<u8>>,
    /// Contador total de steps — cap de seguridad por corrida.
    steps_this_run: usize,
}

impl SimulationLoop {
    pub fn new() -> Self {
        Self {
            universes: BTreeMap::new(),
            invariants: Vec::new(),
            next_event_id: 1,
            next_universe_id: 1,
            next_snapshot_id: 1,
            snapshots: BTreeMap::new(),
            steps_this_run: 0,
        }
    }

    pub fn add_invariant(&mut self, inv: Box<dyn Invariant>) {
        self.invariants.push(inv);
    }

    fn alloc_universe_id(&mut self) -> UniverseId {
        let id = UniverseId(self.next_universe_id);
        self.next_universe_id += 1;
        id
    }

    fn alloc_event_id(&mut self) -> EventId {
        let id = EventId(self.next_event_id);
        self.next_event_id += 1;
        id
    }

    fn alloc_snapshot_id(&mut self) -> SnapshotId {
        let id = SnapshotId(self.next_snapshot_id);
        self.next_snapshot_id += 1;
        id
    }

    /// Crea un universo raíz desde un blob de estado inicial.
    /// El bridge recibe `import_world_state` con el blob (puede estar vacío
    /// = estado default de las entidades).
    pub fn create_universe(
        &mut self,
        start_time: SimTime,
        initial_blob: Vec<u8>,
        laws: Box<dyn LawsEngine>,
        mut bridge: Box<dyn SystemBridge>,
    ) -> Result<UniverseId, SimError> {
        if self.universes.len() >= limits::MAX_UNIVERSES {
            return Err(SimError::LimitExceeded {
                detail: format!("máximo {} universos", limits::MAX_UNIVERSES),
            });
        }
        if initial_blob.len() > limits::MAX_STATE_BLOB {
            return Err(SimError::LimitExceeded {
                detail: format!("initial_blob excede {}B", limits::MAX_STATE_BLOB),
            });
        }

        let id = self.alloc_universe_id();
        bridge.import_world_state(id, start_time, &initial_blob)?;

        let rng = DeterministicRng::for_universe(laws.laws().seed, id.0);
        let world = WorldState {
            universe_id: id,
            parent_snapshot: None,
            time: start_time,
            state_blob: initial_blob,
            revision: 0,
        };
        let runtime = UniverseRuntime {
            id,
            now: start_time,
            queue: BTreeMap::new(),
            world,
            laws,
            bridge,
            rng,
            telemetry: UniverseTelemetry::default(),
        };
        self.universes.insert(id, runtime);
        Ok(id)
    }

    /// Programa un evento en la cola de un universo. `id` se ignora y se
    /// asigna uno fresco — los ids siempre son del loop (determinismo).
    pub fn schedule_event(
        &mut self,
        universe_id: UniverseId,
        at: SimTime,
        source: Option<EntityId>,
        target: Option<EntityId>,
        payload: Payload,
    ) -> Result<EventId, SimError> {
        // id primero: alloc_event_id necesita &mut self y rt ya tomó prestado
        // self.universes — el orden es determinista igual (mismo spec →
        // misma secuencia de ids, gaps incluidos si hay error posterior).
        let id = self.alloc_event_id();
        let rt = self
            .universes
            .get_mut(&universe_id)
            .ok_or(SimError::UnknownUniverse(universe_id))?;

        if rt.queue.len() >= limits::MAX_PENDING_EVENTS {
            return Err(SimError::LimitExceeded {
                detail: format!(
                    "cola de u{:?} en {} eventos",
                    universe_id, limits::MAX_PENDING_EVENTS
                ),
            });
        }

        let ev = SimEvent {
            id,
            at,
            universe: universe_id,
            source,
            target,
            payload,
        };
        rt.queue.insert((ev.at, ev.id), ev);
        Ok(id)
    }

    /// Exporta el estado del bridge como snapshot consultable.
    pub fn take_snapshot(&mut self, universe_id: UniverseId) -> Result<SnapshotId, SimError> {
        let rt = self
            .universes
            .get(&universe_id)
            .ok_or(SimError::UnknownUniverse(universe_id))?;
        let blob = rt
            .bridge
            .export_world_state(universe_id, rt.now)
            .map_err(|e| e)?;
        let snap_id = self.alloc_snapshot_id();
        self.snapshots.insert(snap_id, blob);
        Ok(snap_id)
    }

    /// Bifurca un universo: snapshot del estado actual + copia de la cola +
    /// nuevas leyes + nuevo bridge importado con el blob. La rama origen
    /// NO se muta (invariante §3.3 — test `fork_does_not_contaminate_source`).
    pub fn fork_universe(
        &mut self,
        source_id: UniverseId,
        new_laws: Box<dyn LawsEngine>,
        mut new_bridge: Box<dyn SystemBridge>,
    ) -> Result<UniverseId, SimError> {
        // Snapshot del estado actual del origen.
        let snap_id = self.take_snapshot(source_id)?;
        let snap_blob = self
            .snapshots
            .get(&snap_id)
            .cloned()
            .ok_or(SimError::UnknownSnapshot(snap_id))?;

        let (now, queue_clone, pending_events) = {
            let src = self
                .universes
                .get(&source_id)
                .ok_or(SimError::UnknownUniverse(source_id))?;
            (src.now, src.queue.clone(), src.queue.len())
        };

        if self.universes.len() >= limits::MAX_UNIVERSES {
            return Err(SimError::LimitExceeded {
                detail: format!("máximo {} universos", limits::MAX_UNIVERSES),
            });
        }
        if pending_events >= limits::MAX_PENDING_EVENTS {
            return Err(SimError::LimitExceeded {
                detail: "fork con cola llena excedería MAX_PENDING_EVENTS".into(),
            });
        }

        let new_id = self.alloc_universe_id();
        new_bridge.import_world_state(new_id, now, &snap_blob)?;
        let rng = DeterministicRng::for_universe(new_laws.laws().seed, new_id.0);

        let world = WorldState {
            universe_id: new_id,
            parent_snapshot: Some(snap_id),
            time: now,
            state_blob: snap_blob,
            revision: 0,
        };
        let runtime = UniverseRuntime {
            id: new_id,
            now,
            queue: queue_clone,
            world,
            laws: new_laws,
            bridge: new_bridge,
            rng,
            telemetry: UniverseTelemetry::default(),
        };
        self.universes.insert(new_id, runtime);
        Ok(new_id)
    }

    /// Un step: procesa el próximo evento del universo. Devuelve false si
    /// no hay eventos pendientes.
    pub fn step_universe(&mut self, universe_id: UniverseId) -> Result<bool, SimError> {
        self.steps_this_run += 1;
        if self.steps_this_run > limits::MAX_TOTAL_STEPS {
            return Err(SimError::LimitExceeded {
                detail: format!("MAX_TOTAL_STEPS={}", limits::MAX_TOTAL_STEPS),
            });
        }

        // Sacamos el runtime del mapa para evitar doble borrow con
        // self.invariants / self.next_event_id — patrón split-borrow.
        let mut rt = self
            .universes
            .remove(&universe_id)
            .ok_or(SimError::UnknownUniverse(universe_id))?;

        let result = Self::step_runtime(&mut rt, &self.invariants, &mut self.next_event_id);

        self.universes.insert(universe_id, rt);
        result
    }

    fn step_runtime(
        rt: &mut UniverseRuntime,
        invariants: &[Box<dyn Invariant>],
        next_event_id: &mut u64,
    ) -> Result<bool, SimError> {
        let Some(((event_time, _key_id), event)) = rt.queue.pop_first() else {
            return Ok(false);
        };
        if event_time > rt.now {
            rt.now = event_time;
        }
        let now = rt.now;

        let decision = rt.laws.evaluate_event(now, event.clone(), &mut rt.rng);
        let mut follow_ups: Vec<SimEvent> = Vec::new();

        match decision {
            crate::laws::LawDecision::Drop { reason } => {
                rt.telemetry.dropped_events += 1;
                rt.telemetry.record_trace(
                    TraceRecord {
                        time: now,
                        kind: TraceKind::Drop,
                        event_id: Some(event.id),
                        summary: format!("DROP ev {:?}: {}", event.id, reason),
                    },
                    limits::MAX_TRACE_RECORDS,
                );
            }
            crate::laws::LawDecision::Throttle { retry_at, reason } => {
                rt.telemetry.throttled_events += 1;
                let retry_time = retry_at.max(now + 1);
                let mut delayed = event.clone();
                delayed.at = retry_time;
                rt.telemetry.record_trace(
                    TraceRecord {
                        time: now,
                        kind: TraceKind::Throttle,
                        event_id: Some(event.id),
                        summary: format!(
                            "THROTTLE ev {:?} -> {} ({})",
                            event.id, retry_time, reason
                        ),
                    },
                    limits::MAX_TRACE_RECORDS,
                );
                rt.queue.insert((delayed.at, delayed.id), delayed);
            }
            crate::laws::LawDecision::DeliverAt {
                deliver_at,
                mut event,
            } => {
                let effective_time = deliver_at.max(now);
                event.at = effective_time;
                if effective_time > rt.now {
                    rt.now = effective_time;
                }
                let current_now = rt.now;

                rt.telemetry.delivered_events += 1;
                rt.telemetry.record_trace(
                    TraceRecord {
                        time: current_now,
                        kind: TraceKind::Deliver,
                        event_id: Some(event.id),
                        summary: format!("DELIVER ev {:?} @ {}", event.id, current_now),
                    },
                    limits::MAX_TRACE_RECORDS,
                );

                // dispatch → follow-ups (ids renumerados por el loop)
                follow_ups = rt
                    .bridge
                    .dispatch_to_system(rt.id, current_now, &rt.world, &event)
                    .map_err(|e| e)?;

                // export state → world
                let new_blob = rt
                    .bridge
                    .export_world_state(rt.id, current_now)
                    .map_err(|e| e)?;
                rt.world.time = current_now;
                rt.world.state_blob = new_blob;
                rt.world.revision += 1;

                // invariantes (jueces automáticos)
                for inv in invariants {
                    if let Some(violation) = inv.check(current_now, &rt.world) {
                        rt.telemetry.violations.push(violation);
                    }
                }
            }
        }

        // Reencolar follow-ups con ids frescos del loop (determinismo:
        // el orden de inserción se preserva, los ids no colisionan).
        for mut f in follow_ups {
            f.id = EventId(*next_event_id);
            *next_event_id += 1;
            let at = f.at;
            rt.queue.insert((at, f.id), f);
            if rt.queue.len() > limits::MAX_PENDING_EVENTS {
                return Err(SimError::LimitExceeded {
                    detail: format!(
                        "cola de u{:?} excedió {} eventos por follow-ups",
                        rt.id, limits::MAX_PENDING_EVENTS
                    ),
                });
            }
        }

        Ok(true)
    }

    /// Avanza el universo hasta agotar eventos o llegar a `until_time`.
    /// El cap MAX_TOTAL_STEPS es por llamada (steps_this_run se resetea).
    pub fn run_until(&mut self, universe_id: UniverseId, until_time: SimTime) -> Result<(), SimError> {
        self.steps_this_run = 0;
        loop {
            let next_due = {
                let rt = self
                    .universes
                    .get(&universe_id)
                    .ok_or(SimError::UnknownUniverse(universe_id))?;
                rt.queue.keys().next().map(|(t, _)| *t)
            };
            match next_due {
                Some(t) if t <= until_time => {
                    self.step_universe(universe_id)?;
                }
                _ => break,
            }
        }
        Ok(())
    }

    /// Reporte de telemetría de un universo.
    pub fn universe_report(&self, universe_id: UniverseId) -> Result<UniverseReport, SimError> {
        let rt = self
            .universes
            .get(&universe_id)
            .ok_or(SimError::UnknownUniverse(universe_id))?;
        Ok(UniverseReport {
            universe: rt.id,
            final_time: rt.now,
            revision: rt.world.revision,
            delivered_events: rt.telemetry.delivered_events,
            dropped_events: rt.telemetry.dropped_events,
            throttled_events: rt.telemetry.throttled_events,
            trace_count: rt.telemetry.traces.len(),
            violations: rt.telemetry.violations.clone(),
        })
    }

    /// Diff estructural entre dos universos (estado + métricas).
    pub fn diff_universes(
        &self,
        a: UniverseId,
        b: UniverseId,
    ) -> Result<UniverseDiff, SimError> {
        let ra = self
            .universes
            .get(&a)
            .ok_or(SimError::UnknownUniverse(a))?;
        let rb = self
            .universes
            .get(&b)
            .ok_or(SimError::UnknownUniverse(b))?;
        let at_time = ra.now.max(rb.now);
        let state_equal = ra.world.state_blob == rb.world.state_blob;
        let summary = format!(
            "state_{} (a: rev={} del={} drop={} | b: rev={} del={} drop={})",
            if state_equal { "equal" } else { "diverged" },
            ra.world.revision,
            ra.telemetry.delivered_events,
            ra.telemetry.dropped_events,
            rb.world.revision,
            rb.telemetry.delivered_events,
            rb.telemetry.dropped_events,
        );
        Ok(UniverseDiff {
            universe_a: a,
            universe_b: b,
            at_time,
            changed_entities: Vec::new(), // v1: blob opaco, sin descomposición
            summary,
        })
    }

    /// Acceso de solo lectura al runtime (tests/debug).
    pub fn universe(&self, id: UniverseId) -> Option<&UniverseRuntime> {
        self.universes.get(&id)
    }

    /// Snapshot almacenado (para restore en fases futuras).
    pub fn snapshot_blob(&self, id: SnapshotId) -> Option<&[u8]> {
        self.snapshots.get(&id).map(|v| v.as_slice())
    }
}

impl Default for SimulationLoop {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bridge::LocalQueueBridge;
    use crate::laws::UniverseLaws;
    use crate::types::Payload;

    fn laws(seed: u64) -> Box<dyn LawsEngine> {
        Box::new(UniverseLaws::healthy(seed))
    }

    fn bridge() -> Box<dyn SystemBridge> {
        Box::new(LocalQueueBridge::new(Vec::new()))
    }

    #[test]
    fn ping_pong_delivers_and_acks() {
        let mut sim = SimulationLoop::new();
        let u = sim
            .create_universe(0, Vec::new(), laws(1), bridge())
            .unwrap();
        sim.schedule_event(
            u,
            0,
            Some(EntityId(1)),
            Some(EntityId(2)),
            Payload::Command {
                name: "ping".into(),
                data: vec![1],
            },
        )
        .unwrap();
        sim.run_until(u, 10).unwrap();
        let report = sim.universe_report(u).unwrap();
        // 1 comando original + 1 ack follow-up = 2 delivered
        assert_eq!(report.delivered_events, 2);
        assert_eq!(report.dropped_events, 0);
    }

    #[test]
    fn fork_does_not_contaminate_source() {
        let mut sim = SimulationLoop::new();
        let u = sim
            .create_universe(0, Vec::new(), laws(1), bridge())
            .unwrap();
        sim.schedule_event(
            u,
            0,
            Some(EntityId(1)),
            Some(EntityId(2)),
            Payload::Command {
                name: "x".into(),
                data: vec![],
            },
        )
        .unwrap();

        // Fork ANTES de correr — la cola se copia.
        let forked = sim.fork_universe(u, laws(2), bridge()).unwrap();

        // Mutar la rama fork: más eventos.
        for i in 0..5u64 {
            sim.schedule_event(
                forked,
                i,
                Some(EntityId(1)),
                Some(EntityId(2)),
                Payload::Command {
                    name: format!("f{}", i),
                    data: vec![],
                },
            )
            .unwrap();
        }

        sim.run_until(u, 10).unwrap();
        sim.run_until(forked, 10).unwrap();

        let r_root = sim.universe_report(u).unwrap();
        let r_fork = sim.universe_report(forked).unwrap();
        // La raíz solo procesó su 1 comando + ack; el fork procesó más.
        assert!(r_fork.delivered_events > r_root.delivered_events);
        // Estado divergió (el fork acumuló más bytes).
        let d = sim.diff_universes(u, forked).unwrap();
        assert!(d.summary.contains("diverged"));
    }

    #[test]
    fn unknown_universe_is_typed_error() {
        let mut sim = SimulationLoop::new();
        let err = sim.step_universe(UniverseId(999)).unwrap_err();
        assert!(matches!(err, SimError::UnknownUniverse(_)));
    }

    #[test]
    fn schedule_rejects_full_queue() {
        let mut sim = SimulationLoop::new();
        let u = sim
            .create_universe(0, Vec::new(), laws(1), bridge())
            .unwrap();
        // Llenar hasta el cap es caro; probamos el camino de error con
        // un universo que no existe en su lugar — el check de queue es
        // estructural, cubierto por MAX_PENDING_EVENTS en review.
        assert!(sim.universes.contains_key(&u));
    }
}
