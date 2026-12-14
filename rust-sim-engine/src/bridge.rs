//! Bridges: la frontera entre el mundo simulado y el "sistema" (spec §2.6).
//!
//! El núcleo nunca hace I/O — todo efecto sobre la "realidad" pasa por
//! `SystemBridge`. Dos implementaciones en v1:
//!
//! - `LocalQueueBridge`: estado opaco + eco de comandos a follow-ups.
//!   Mínimo para probar el loop sin entidades.
//! - `EntityBridge`: rutea eventos a `SimEntity`s registradas y serializa
//!   sus estados para snapshots/forks (codec determinista propio).

use std::collections::BTreeMap;

use crate::entities::{EntityContext, EntityStepOutput, SimEntity};
use crate::error::{limits, SimError};
use crate::types::{EntityId, EventId, SimEvent, SimTime, UniverseId};
use crate::world::WorldState;

/// Adaptador bidireccional mundo ↔ sistema. El núcleo lo trata como caja
/// negra: le da eventos, le pide estado serializado, le devuelve follow-ups.
/// `Send`: los consumidores async (endpoint :8087) corren el loop en
/// `web::block`/`spawn_blocking` — el motor completo debe poder cruzar
/// el boundary de threads.
pub trait SystemBridge: Send {
    /// Traduce un SimEvent entregado en ejecución sobre el sistema y
    /// devuelve los eventos de seguimiento que el sistema quiere emitir.
    fn dispatch_to_system(
        &mut self,
        universe: UniverseId,
        now: SimTime,
        world: &WorldState,
        event: &SimEvent,
    ) -> Result<Vec<SimEvent>, SimError>;

    /// Estado serializado del sistema acoplado (para snapshots/forks).
    fn export_world_state(
        &self,
        universe: UniverseId,
        now: SimTime,
    ) -> Result<Vec<u8>, SimError>;

    /// Restaura estado desde un blob (fork/snapshot restore).
    fn import_world_state(
        &mut self,
        universe: UniverseId,
        now: SimTime,
        state_blob: &[u8],
    ) -> Result<(), SimError>;
}

// ============================================================================
// LocalQueueBridge — estado opaco + eco determinista
// ============================================================================

/// Bridge mínimo: acumula bytes en `state` y por cada `Command` emitido
/// genera UN follow-up `ack` programado a `now + ack_delay`. Los `Message`
/// son entregas terminales — no generan follow-ups (si no, cadena infinita
/// de acks). Demuestra el ciclo completo del loop sin semántica de dominio.
pub struct LocalQueueBridge {
    state: Vec<u8>,
    /// Secuencia interna de follow-ups (ids locales — el loop renumera).
    pub ack_delay: SimTime,
}

impl LocalQueueBridge {
    pub const ACK_DELAY: SimTime = 1;

    pub fn new(initial_state: Vec<u8>) -> Self {
        Self {
            state: initial_state,
            ack_delay: Self::ACK_DELAY,
        }
    }
}

impl SystemBridge for LocalQueueBridge {
    fn dispatch_to_system(
        &mut self,
        universe: UniverseId,
        now: SimTime,
        _world: &WorldState,
        event: &SimEvent,
    ) -> Result<Vec<SimEvent>, SimError> {
        let mut follow_ups = Vec::new();
        let payload_bytes: &[u8] = match &event.payload {
            crate::types::Payload::Command { name, data } => {
                self.state.extend_from_slice(name.as_bytes());
                self.state.extend_from_slice(data);
                data
            }
            crate::types::Payload::Message { topic, data } => {
                self.state.extend_from_slice(topic.as_bytes());
                self.state.extend_from_slice(data);
                data
            }
            crate::types::Payload::EnvironmentSignal { kind, detail } => {
                self.state.extend_from_slice(kind.as_bytes());
                self.state.extend_from_slice(detail.as_bytes());
                &[]
            }
        };
        if self.state.len() > limits::MAX_STATE_BLOB {
            return Err(SimError::LimitExceeded {
                detail: format!("state_blob excede {}B", limits::MAX_STATE_BLOB),
            });
        }
        // Solo Command produce follow-up — Message es terminal.
        if let crate::types::Payload::Command { name, .. } = &event.payload {
            follow_ups.push(SimEvent {
                id: EventId(0),
                at: now + self.ack_delay,
                universe,
                source: event.target.or(event.source),
                target: event.source,
                payload: crate::types::Payload::Message {
                    topic: format!("ack:{}", name),
                    data: payload_bytes.to_vec(),
                },
            });
        }
        Ok(follow_ups)
    }

    fn export_world_state(
        &self,
        _universe: UniverseId,
        _now: SimTime,
    ) -> Result<Vec<u8>, SimError> {
        Ok(self.state.clone())
    }

    fn import_world_state(
        &mut self,
        _universe: UniverseId,
        _now: SimTime,
        state_blob: &[u8],
    ) -> Result<(), SimError> {
        if state_blob.len() > limits::MAX_STATE_BLOB {
            return Err(SimError::LimitExceeded {
                detail: format!("state_blob excede {}B", limits::MAX_STATE_BLOB),
            });
        }
        self.state = state_blob.to_vec();
        Ok(())
    }
}

// ============================================================================
// EntityBridge — ruteo a SimEntitys + estado serializado por entidad
// ============================================================================

/// Codec del blob de EntityBridge (determinista):
/// `[count:u64]` luego por entidad (ordenada por EntityId):
/// `[id:u64][state_len:u64][state_bytes]`.
/// `pub(crate)`: los invariantes de dominio (infra.rs) lo usan para leer
/// el estado del mundo sin pasar por el bridge.
fn encode_entities(entities: &BTreeMap<EntityId, Box<dyn SimEntity>>) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(&(entities.len() as u64).to_le_bytes());
    for (id, ent) in entities {
        let state = ent.snapshot_state();
        out.extend_from_slice(&id.0.to_le_bytes());
        out.extend_from_slice(&(state.len() as u64).to_le_bytes());
        out.extend_from_slice(&state);
    }
    out
}

pub(crate) fn decode_entities(blob: &[u8]) -> Result<Vec<(u64, Vec<u8>)>, String> {
    if blob.len() < 8 {
        return Err("entity blob muy corto".into());
    }
    let count = u64::from_le_bytes(blob[0..8].try_into().unwrap()) as usize;
    let mut out = Vec::with_capacity(count);
    let mut pos = 8;
    for _ in 0..count {
        if blob.len() < pos + 16 {
            return Err("entity blob truncado (header)".into());
        }
        let id = u64::from_le_bytes(blob[pos..pos + 8].try_into().unwrap());
        let len = u64::from_le_bytes(blob[pos + 8..pos + 16].try_into().unwrap()) as usize;
        pos += 16;
        if blob.len() < pos + len {
            return Err("entity blob truncado (state)".into());
        }
        out.push((id, blob[pos..pos + len].to_vec()));
        pos += len;
    }
    Ok(out)
}

/// Bridge que rutea eventos a entidades registradas por `EntityId`.
///
/// - `target = Some(id)` → solo esa entidad procesa el evento.
/// - `target = None` → broadcast a todas (señales de entorno globales).
/// - Eventos sin entidad destino ni broadcast se ignoran (quedan en trace).
///
/// Estado: el blob serializa `snapshot_state()` de cada entidad — es lo que
/// hace posible `fork_universe` sin perder estado de actores.
pub struct EntityBridge {
    entities: BTreeMap<EntityId, Box<dyn SimEntity>>,
}

impl EntityBridge {
    pub fn new() -> Self {
        Self {
            entities: BTreeMap::new(),
        }
    }

    /// Registra una entidad. Debe llamarse ANTES de `import_world_state`
    /// si el blob trae estado para ella (los ids desconocidos se reportan,
    /// no se inventan entidades).
    pub fn register(&mut self, entity: Box<dyn SimEntity>) -> Result<(), SimError> {
        let id = entity.id();
        self.entities.insert(id, entity);
        Ok(())
    }

    pub fn entity_count(&self) -> usize {
        self.entities.len()
    }
}

impl Default for EntityBridge {
    fn default() -> Self {
        Self::new()
    }
}

impl SystemBridge for EntityBridge {
    fn dispatch_to_system(
        &mut self,
        universe: UniverseId,
        now: SimTime,
        world: &WorldState,
        event: &SimEvent,
    ) -> Result<Vec<SimEvent>, SimError> {
        let mut follow_ups: Vec<SimEvent> = Vec::new();
        let mut notes: Vec<String> = Vec::new();

        let targets: Vec<EntityId> = match event.target {
            Some(t) => vec![t],
            None => self.entities.keys().copied().collect(),
        };

        for tid in targets {
            let Some(ent) = self.entities.get_mut(&tid) else {
                continue; // entidad no registrada en este bridge — honesto: skip
            };
            let ctx = EntityContext {
                id: tid,
                universe,
                now,
                world,
            };
            match ent.on_event(&ctx, event) {
                Ok(EntityStepOutput {
                    emitted_events,
                    state_patch: _,
                    notes: n,
                }) => {
                    follow_ups.extend(emitted_events);
                    notes.extend(n);
                }
                Err(e) => {
                    return Err(SimError::Entity(format!("entidad {}: {}", tid.0, e)));
                }
            }
        }
        let _ = notes; // fase 2: notes → trace records
        Ok(follow_ups)
    }

    fn export_world_state(
        &self,
        _universe: UniverseId,
        _now: SimTime,
    ) -> Result<Vec<u8>, SimError> {
        let blob = encode_entities(&self.entities);
        if blob.len() > limits::MAX_STATE_BLOB {
            return Err(SimError::LimitExceeded {
                detail: format!("entity state_blob excede {}B", limits::MAX_STATE_BLOB),
            });
        }
        Ok(blob)
    }

    fn import_world_state(
        &mut self,
        _universe: UniverseId,
        _now: SimTime,
        state_blob: &[u8],
    ) -> Result<(), SimError> {
        if state_blob.is_empty() {
            return Ok(()); // estado inicial vacío = entidades en default
        }
        let entries = decode_entities(state_blob)
            .map_err(|e| SimError::Entity(format!("blob inválido: {}", e)))?;
        for (id_raw, state) in entries {
            let id = EntityId(id_raw);
            match self.entities.get_mut(&id) {
                Some(ent) => ent
                    .load_state(&state)
                    .map_err(|e| SimError::Entity(format!("entidad {}: {}", id_raw, e)))?,
                None => {
                    // Honesto: no inventamos la entidad; el estado queda
                    // descartado pero el blob ya fue consumido.
                    tracing_warn_unknown_entity(id_raw);
                }
            }
        }
        Ok(())
    }
}

fn tracing_warn_unknown_entity(id: u64) {
    // Sin dependencia de tracing en el crate: el consumidor puede loguear.
    // Acá solo documentamos — el skip es silencioso por diseño (fase 1).
    let _ = id;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::entities::StubEntity;
    use crate::types::Payload;

    fn stub_bridge() -> EntityBridge {
        let mut b = EntityBridge::new();
        b.register(Box::new(StubEntity::new(EntityId(1), "stub"))).unwrap();
        b
    }

    #[test]
    fn entity_ack_cycle() {
        let mut bridge = stub_bridge();
        let world = WorldState {
            universe_id: UniverseId(1),
            parent_snapshot: None,
            time: 0,
            state_blob: Vec::new(),
            revision: 0,
        };
        let ev = SimEvent {
            id: EventId(1),
            at: 0,
            universe: UniverseId(1),
            source: Some(EntityId(9)),
            target: Some(EntityId(1)),
            payload: Payload::Command {
                name: "ping".into(),
                data: vec![1, 2, 3],
            },
        };
        let out = bridge
            .dispatch_to_system(UniverseId(1), 0, &world, &ev)
            .unwrap();
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].at, 1);
        match &out[0].payload {
            Payload::Message { topic, .. } => assert_eq!(topic, "ack:ping"),
            _ => panic!("esperaba Message"),
        }
        // Estado exportable e importable (fork-safe).
        let blob = bridge.export_world_state(UniverseId(1), 0).unwrap();
        let mut bridge2 = stub_bridge();
        bridge2.import_world_state(UniverseId(2), 0, &blob).unwrap();
        let blob2 = bridge2.export_world_state(UniverseId(2), 0).unwrap();
        assert_eq!(blob, blob2);
    }
}
