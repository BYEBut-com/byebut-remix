//! Entidades del mundo: actores que reaccionan a eventos (spec §2.5).
//!
//! En v1 las entidades viven DEL LADO DEL BRIDGE (son parte del "sistema"
//! simulado, no del core). El core solo transporta eventos; el bridge
//! decide qué entidad los procesa.

use crate::types::{EntityId, SimEvent, SimTime, UniverseId};
use crate::world::WorldState;

/// Contexto inmutable que recibe una entidad al procesar un evento.
pub struct EntityContext<'a> {
    pub id: EntityId,
    pub universe: UniverseId,
    pub now: SimTime,
    pub world: &'a WorldState,
}

/// Salida de un paso de entidad.
#[derive(Debug, Clone, Default)]
pub struct EntityStepOutput {
    /// Eventos que la entidad quiere emitir (el loop los reprograma).
    pub emitted_events: Vec<SimEvent>,
    /// Patch de estado local opcional (bytes opacos — el bridge decide).
    pub state_patch: Option<Vec<u8>>,
    /// Notas de depuración para traces.
    pub notes: Vec<String>,
}

/// Actor del mundo. `snapshot_state`/`load_state` son lo que hace posible
/// el fork: sin serialización de estado no hay universos paralelos.
pub trait SimEntity: Send {
    fn id(&self) -> EntityId;
    fn role(&self) -> &str;

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String>;

    fn snapshot_state(&self) -> Vec<u8>;
    fn load_state(&mut self, data: &[u8]) -> Result<(), String>;
}

/// Entidad mínima para tests y escenarios stub: acumula comandos en un
/// contador y emite un ack por cada uno. Demuestra el ciclo
/// evento→respuesta→reagenda sin semántica de dominio.
pub struct StubEntity {
    pub entity_id: EntityId,
    pub entity_role: String,
    /// Estado local serializable: [counter:u64][last_command:bytes].
    counter: u64,
    last_command: Vec<u8>,
}

impl StubEntity {
    pub fn new(id: EntityId, role: impl Into<String>) -> Self {
        Self {
            entity_id: id,
            entity_role: role.into(),
            counter: 0,
            last_command: Vec::new(),
        }
    }
}

impl SimEntity for StubEntity {
    fn id(&self) -> EntityId {
        self.entity_id
    }
    fn role(&self) -> &str {
        &self.entity_role
    }

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String> {
        match &event.payload {
            crate::types::Payload::Command { name, data } => {
                self.counter += 1;
                self.last_command = name.clone().into_bytes();
                self.last_command.extend_from_slice(data);
                let mut ack_data = self.counter.to_le_bytes().to_vec();
                ack_data.extend_from_slice(&self.entity_id.0.to_le_bytes());
                Ok(EntityStepOutput {
                    emitted_events: vec![SimEvent {
                        id: crate::types::EventId(0),
                        at: ctx.now + 1,
                        universe: ctx.universe,
                        source: Some(self.entity_id),
                        target: event.source,
                        payload: crate::types::Payload::Message {
                            topic: format!("ack:{}", name),
                            data: ack_data,
                        },
                    }],
                    state_patch: None,
                    notes: vec![format!("stub cmd {} → counter={}", name, self.counter)],
                })
            }
            _ => Ok(EntityStepOutput::default()),
        }
    }

    fn snapshot_state(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(8 + 8 + self.last_command.len());
        out.extend_from_slice(&self.counter.to_le_bytes());
        out.extend_from_slice(&(self.last_command.len() as u64).to_le_bytes());
        out.extend_from_slice(&self.last_command);
        out
    }

    fn load_state(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() < 16 {
            return Err("stub state muy corto".into());
        }
        self.counter = u64::from_le_bytes(data[0..8].try_into().unwrap());
        let len = u64::from_le_bytes(data[8..16].try_into().unwrap()) as usize;
        if data.len() < 16 + len {
            return Err("stub state truncado".into());
        }
        self.last_command = data[16..16 + len].to_vec();
        Ok(())
    }
}
