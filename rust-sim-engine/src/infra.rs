//! Dominio infraestructura/agentes (spec §4): Gateway + Sidecars +
//! invariantes + escenario what-if base.
//!
//! Modelo v1 (honesto, mínimo pero real):
//!
//! ```text
//!   estímulos (task_submit, source=None)
//!        │ Command "task_submit"
//!        ▼
//!   GatewayEntity (id=1)          SidecarEntity (ids 2..=N)
//!   · round-robin sobre sidecars  · health up/down
//!   · tasks{ id → estado }        · completed/failed counters
//!   · submitted/completed/failed  · crash_at / recovered_at
//!        │ Command "task_assign"        │ Message "task_result"/"task_failed"
//!        └──────────────► (leyes: latencia/drop/partición) ◄──────────────┘
//! ```
//!
//! Las leyes (NetworkLaw/ResourceLaw) deciden qué eventos llegan; las
//! entidades solo reaccionan a lo entregado. Una asignación perdida por
//! partición NO se reintenta → la task queda en limbo → el invariante
//! `TaskLimboInvariant` lo reporta como hallazgo (no como bug del motor).
//!
//! Estado serializable por entidad (fork-safe). Los codecs son binarios
//! little-endian con tag de 1 byte: `b'G'` gateway, `b'S'` sidecar — los
//! invariantes identifican el rol por tag, no por EntityId.

use std::cell::RefCell;
use std::collections::{BTreeMap, HashSet};

use crate::bridge::decode_entities;
use crate::entities::{EntityContext, EntityStepOutput, SimEntity};
use crate::error::SimError;
use crate::laws::{PartitionWindow, UniverseLaws};
use crate::runner::{ScenarioBranch, ScenarioSpec};
use crate::telemetry::{Invariant, InvariantViolation};
use crate::types::{EntityId, Payload, SimEvent, SimTime, UniverseId};
use crate::world::WorldState;

// ============================================================================
// Constantes del escenario
// ============================================================================

/// EntityId del gateway (Express :3102 del mundo real).
pub const GATEWAY_ID: EntityId = EntityId(1);
/// Primer EntityId de sidecar; los N sidecars son `sidecar_id(0..N)`.
pub const FIRST_SIDECAR_ID: u64 = 2;
/// Sidecars del escenario base.
pub const N_SIDECARS: usize = 5;
/// Ticks que tarda un sidecar sano en producir un task_result.
pub const SERVICE_TICKS: SimTime = 3;
/// Ventana de partición del escenario (ticks).
pub const PARTITION_FROM: SimTime = 40;
pub const PARTITION_TO: SimTime = 80;
/// Momento del node_crash / node_heal del escenario.
pub const CRASH_AT: SimTime = 60;
pub const HEAL_AT: SimTime = 90;
/// Horizontes por defecto.
pub const SUBMIT_UNTIL: SimTime = 90;
pub const STEP: SimTime = 5;
pub const UNTIL_TIME: SimTime = 130;
/// Umbral de limbo: una task pendiente por más de estos ticks es hallazgo.
pub const TASK_LIMBO_TICKS: SimTime = 50;
/// Umbral de recuperación de nodo (crash→heal).
pub const MAX_RECOVERY_TICKS: SimTime = 40;

pub fn sidecar_id(index: usize) -> EntityId {
    EntityId(FIRST_SIDECAR_ID + index as u64)
}

pub fn default_sidecar_ids() -> Vec<EntityId> {
    (0..N_SIDECARS).map(sidecar_id).collect()
}

// ============================================================================
// Codecs de estado (deterministas — forks dependen de esto)
// ============================================================================

fn put_u64(out: &mut Vec<u8>, v: u64) {
    out.extend_from_slice(&v.to_le_bytes());
}
fn get_u64(data: &[u8], pos: &mut usize) -> Result<u64, String> {
    if data.len() < *pos + 8 {
        return Err("state truncado (u64)".into());
    }
    let v = u64::from_le_bytes(data[*pos..*pos + 8].try_into().unwrap());
    *pos += 8;
    Ok(v)
}
/// Option<u64> serializado: u64::MAX = None.
fn put_opt(out: &mut Vec<u8>, v: Option<u64>) {
    put_u64(out, v.unwrap_or(u64::MAX));
}
fn get_opt(data: &[u8], pos: &mut usize) -> Result<Option<u64>, String> {
    let v = get_u64(data, pos)?;
    Ok(if v == u64::MAX { None } else { Some(v) })
}

// ============================================================================
// SidecarEntity
// ============================================================================

/// Salud del sidecar: 0=down, 1=degraded, 2=up.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SidecarHealth {
    Down = 0,
    Degraded = 1,
    Up = 2,
}

impl SidecarHealth {
    fn from_u8(v: u8) -> Self {
        match v {
            0 => Self::Down,
            1 => Self::Degraded,
            _ => Self::Up,
        }
    }
}

/// Estado serializable de un sidecar. Vista pública para tests/invariantes.
#[derive(Debug, Clone, PartialEq)]
pub struct SidecarState {
    pub health: SidecarHealth,
    pub tasks_completed: u64,
    pub tasks_failed: u64,
    pub last_event_at: u64,
    pub uptime_ticks: u64,
    pub crash_at: Option<u64>,
    pub recovered_at: Option<u64>,
}

impl Default for SidecarState {
    fn default() -> Self {
        Self {
            health: SidecarHealth::Up,
            tasks_completed: 0,
            tasks_failed: 0,
            last_event_at: 0,
            uptime_ticks: 0,
            crash_at: None,
            recovered_at: None,
        }
    }
}

/// Sidecar del swarm: recibe `task_assign`, devuelve `task_result` /
/// `task_failed`. Reacciona a señales `node_crash` / `node_heal` / `degrade`.
pub struct SidecarEntity {
    pub entity_id: EntityId,
    state: SidecarState,
}

impl SidecarEntity {
    pub fn new(id: EntityId) -> Self {
        Self {
            entity_id: id,
            state: SidecarState::default(),
        }
    }

    pub fn state(&self) -> &SidecarState {
        &self.state
    }
}

impl SimEntity for SidecarEntity {
    fn id(&self) -> EntityId {
        self.entity_id
    }
    fn role(&self) -> &str {
        "sidecar"
    }

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String> {
        self.state.last_event_at = ctx.now;
        let mut out = EntityStepOutput::default();

        match &event.payload {
            Payload::Command { name, data } if name == "task_assign" => {
                if data.len() < 8 {
                    return Err("task_assign sin task_id".into());
                }
                let task_id = u64::from_le_bytes(data[..8].try_into().unwrap());
                match self.state.health {
                    SidecarHealth::Up | SidecarHealth::Degraded => {
                        self.state.tasks_completed += 1;
                        self.state.uptime_ticks += SERVICE_TICKS;
                        out.emitted_events.push(SimEvent {
                            id: crate::types::EventId(0),
                            at: ctx.now + SERVICE_TICKS,
                            universe: ctx.universe,
                            source: Some(self.entity_id),
                            target: event.source,
                            payload: Payload::Message {
                                topic: "task_result".into(),
                                data: task_id.to_le_bytes().to_vec(),
                            },
                        });
                        out.notes.push(format!("sidecar {} completa task {}", self.entity_id.0, task_id));
                    }
                    SidecarHealth::Down => {
                        self.state.tasks_failed += 1;
                        out.emitted_events.push(SimEvent {
                            id: crate::types::EventId(0),
                            at: ctx.now + 1,
                            universe: ctx.universe,
                            source: Some(self.entity_id),
                            target: event.source,
                            payload: Payload::Message {
                                topic: "task_failed".into(),
                                data: task_id.to_le_bytes().to_vec(),
                            },
                        });
                        out.notes.push(format!("sidecar {} caído rechaza task {}", self.entity_id.0, task_id));
                    }
                }
            }
            Payload::EnvironmentSignal { kind, .. } => match kind.as_str() {
                "node_crash" => {
                    self.state.health = SidecarHealth::Down;
                    self.state.crash_at = Some(ctx.now);
                    self.state.recovered_at = None;
                    out.notes.push(format!("sidecar {} crash @{}", self.entity_id.0, ctx.now));
                }
                "node_heal" => {
                    if self.state.health == SidecarHealth::Down {
                        self.state.health = SidecarHealth::Up;
                        self.state.recovered_at = Some(ctx.now);
                    }
                    out.notes.push(format!("sidecar {} heal @{}", self.entity_id.0, ctx.now));
                }
                "degrade" => {
                    if self.state.health == SidecarHealth::Up {
                        self.state.health = SidecarHealth::Degraded;
                    }
                }
                "restore" => {
                    self.state.health = SidecarHealth::Up;
                }
                _ => {}
            },
            _ => {}
        }
        Ok(out)
    }

    fn snapshot_state(&self) -> Vec<u8> {
        let s = &self.state;
        let mut out = Vec::with_capacity(64);
        out.push(b'S');
        out.push(s.health as u8);
        put_u64(&mut out, s.tasks_completed);
        put_u64(&mut out, s.tasks_failed);
        put_u64(&mut out, s.last_event_at);
        put_u64(&mut out, s.uptime_ticks);
        put_opt(&mut out, s.crash_at);
        put_opt(&mut out, s.recovered_at);
        out
    }

    fn load_state(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() < 50 || data[0] != b'S' {
            return Err("sidecar state inválido".into());
        }
        let mut pos = 1;
        self.state.health = SidecarHealth::from_u8(data[pos]);
        pos += 1;
        self.state.tasks_completed = get_u64(data, &mut pos)?;
        self.state.tasks_failed = get_u64(data, &mut pos)?;
        self.state.last_event_at = get_u64(data, &mut pos)?;
        self.state.uptime_ticks = get_u64(data, &mut pos)?;
        self.state.crash_at = get_opt(data, &mut pos)?;
        self.state.recovered_at = get_opt(data, &mut pos)?;
        Ok(())
    }
}

// ============================================================================
// GatewayEntity
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskStatus {
    Pending = 0,
    Completed = 1,
    Failed = 2,
}

/// Registro de una task en el gateway.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TaskRecord {
    pub task_id: u64,
    pub submitted_at: SimTime,
    pub assigned_to: u64,
    pub status: TaskStatus,
    pub resolved_at: Option<SimTime>,
}

/// Estado serializable del gateway.
#[derive(Debug, Clone, PartialEq)]
pub struct GatewayState {
    pub next_task_id: u64,
    pub rr_index: u64,
    pub submitted: u64,
    pub completed: u64,
    pub failed: u64,
    pub tasks: BTreeMap<u64, TaskRecord>,
}

impl Default for GatewayState {
    fn default() -> Self {
        Self {
            next_task_id: 1,
            rr_index: 0,
            submitted: 0,
            completed: 0,
            failed: 0,
            tasks: BTreeMap::new(),
        }
    }
}

/// Gateway (Express :3102): recibe `task_submit` externos, asigna
/// round-robin a sidecars, resuelve `task_result`/`task_failed`.
/// NO tiene noción de health — el rechazo del sidecar caído ES la señal
/// de failover (realista: el balanceador no sabe que el nodo murió hasta
/// que la conexión falla).
pub struct GatewayEntity {
    pub entity_id: EntityId,
    sidecars: Vec<EntityId>,
    state: GatewayState,
}

impl GatewayEntity {
    pub fn new(id: EntityId, sidecars: Vec<EntityId>) -> Self {
        Self {
            entity_id: id,
            sidecars,
            state: GatewayState::default(),
        }
    }

    pub fn state(&self) -> &GatewayState {
        &self.state
    }
}

impl SimEntity for GatewayEntity {
    fn id(&self) -> EntityId {
        self.entity_id
    }
    fn role(&self) -> &str {
        "gateway"
    }

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String> {
        let mut out = EntityStepOutput::default();
        match &event.payload {
            Payload::Command { name, data } if name == "task_submit" => {
                if self.sidecars.is_empty() {
                    return Err("gateway sin sidecars configurados".into());
                }
                let task_id = self.state.next_task_id;
                self.state.next_task_id += 1;
                let target = self.sidecars
                    [(self.state.rr_index as usize) % self.sidecars.len()];
                self.state.rr_index += 1;
                self.state.submitted += 1;
                self.state.tasks.insert(
                    task_id,
                    TaskRecord {
                        task_id,
                        submitted_at: ctx.now,
                        assigned_to: target.0,
                        status: TaskStatus::Pending,
                        resolved_at: None,
                    },
                );
                let mut assign_data = task_id.to_le_bytes().to_vec();
                assign_data.extend_from_slice(data);
                out.emitted_events.push(SimEvent {
                    id: crate::types::EventId(0),
                    at: ctx.now,
                    universe: ctx.universe,
                    source: Some(self.entity_id),
                    target: Some(target),
                    payload: Payload::Command {
                        name: "task_assign".into(),
                        data: assign_data,
                    },
                });
                out.notes.push(format!("gateway asigna task {} → entidad {}", task_id, target.0));
            }
            Payload::Message { topic, data } if data.len() >= 8 => {
                let task_id = u64::from_le_bytes(data[..8].try_into().unwrap());
                let (new_status, counter) = match topic.as_str() {
                    "task_result" => (TaskStatus::Completed, &mut self.state.completed),
                    "task_failed" => (TaskStatus::Failed, &mut self.state.failed),
                    _ => return Ok(out),
                };
                if let Some(rec) = self.state.tasks.get_mut(&task_id) {
                    if rec.status == TaskStatus::Pending {
                        rec.status = new_status;
                        rec.resolved_at = Some(ctx.now);
                        *counter += 1;
                        out.notes.push(format!("gateway resuelve task {} → {:?}", task_id, new_status));
                    }
                }
            }
            _ => {}
        }
        Ok(out)
    }

    fn snapshot_state(&self) -> Vec<u8> {
        let s = &self.state;
        let mut out = Vec::with_capacity(64 + s.tasks.len() * 40);
        out.push(b'G');
        put_u64(&mut out, s.next_task_id);
        put_u64(&mut out, s.rr_index);
        put_u64(&mut out, s.submitted);
        put_u64(&mut out, s.completed);
        put_u64(&mut out, s.failed);
        put_u64(&mut out, s.tasks.len() as u64);
        for rec in s.tasks.values() {
            put_u64(&mut out, rec.task_id);
            put_u64(&mut out, rec.submitted_at);
            put_u64(&mut out, rec.assigned_to);
            out.push(rec.status as u8);
            put_opt(&mut out, rec.resolved_at);
        }
        out
    }

    fn load_state(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() < 49 || data[0] != b'G' {
            return Err("gateway state inválido".into());
        }
        let mut pos = 1;
        self.state.next_task_id = get_u64(data, &mut pos)?;
        self.state.rr_index = get_u64(data, &mut pos)?;
        self.state.submitted = get_u64(data, &mut pos)?;
        self.state.completed = get_u64(data, &mut pos)?;
        self.state.failed = get_u64(data, &mut pos)?;
        let count = get_u64(data, &mut pos)? as usize;
        self.state.tasks.clear();
        for _ in 0..count {
            let task_id = get_u64(data, &mut pos)?;
            let submitted_at = get_u64(data, &mut pos)?;
            let assigned_to = get_u64(data, &mut pos)?;
            if pos >= data.len() {
                return Err("gateway state truncado (status)".into());
            }
            let status = match data[pos] {
                0 => TaskStatus::Pending,
                1 => TaskStatus::Completed,
                _ => TaskStatus::Failed,
            };
            pos += 1;
            let resolved_at = get_opt(data, &mut pos)?;
            self.state.tasks.insert(
                task_id,
                TaskRecord {
                    task_id,
                    submitted_at,
                    assigned_to,
                    status,
                    resolved_at,
                },
            );
        }
        Ok(())
    }
}

// ============================================================================
// Vistas públicas del estado (para invariantes y tests)
// ============================================================================

/// Vista liviana del gateway decodificada del blob de EntityBridge.
#[derive(Debug, Clone, PartialEq)]
pub struct GatewayView {
    pub submitted: u64,
    pub completed: u64,
    pub failed: u64,
    /// (task_id, submitted_at, status, resolved_at)
    pub tasks: Vec<(u64, SimTime, TaskStatus, Option<SimTime>)>,
}

/// Vista liviana de un sidecar decodificada del blob.
#[derive(Debug, Clone, PartialEq)]
pub struct SidecarView {
    pub entity_id: EntityId,
    pub health: SidecarHealth,
    pub crash_at: Option<u64>,
    pub recovered_at: Option<u64>,
}

/// Decodifica el blob de EntityBridge y devuelve (gateway_view, sidecar_views).
/// `None` en gateway si el blob no tiene entidad con tag `b'G'`.
pub fn parse_infra_state(
    blob: &[u8],
) -> Result<(Option<GatewayView>, Vec<SidecarView>), SimError> {
    let entries = decode_entities(blob).map_err(SimError::Entity)?;
    let mut gateway = None;
    let mut sidecars = Vec::new();
    for (id_raw, state) in entries {
        match state.first() {
            Some(b'G') => {
                let mut pos = 1;
                let _next = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                let _rr = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                let submitted = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                let completed = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                let failed = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                let count = get_u64(&state, &mut pos).map_err(SimError::Entity)? as usize;
                let mut tasks = Vec::with_capacity(count);
                for _ in 0..count {
                    let task_id = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                    let submitted_at = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                    let _assigned = get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                    if pos >= state.len() {
                        return Err(SimError::Entity("gateway tasks truncado".into()));
                    }
                    let status = match state[pos] {
                        0 => TaskStatus::Pending,
                        1 => TaskStatus::Completed,
                        _ => TaskStatus::Failed,
                    };
                    pos += 1;
                    let resolved_at = get_opt(&state, &mut pos).map_err(SimError::Entity)?;
                    tasks.push((task_id, submitted_at, status, resolved_at));
                }
                gateway = Some(GatewayView {
                    submitted,
                    completed,
                    failed,
                    tasks,
                });
            }
            Some(b'S') => {
                if state.len() < 50 {
                    continue;
                }
                let health = SidecarHealth::from_u8(state[1]);
                let mut pos = 2;
                // completed, failed, last_event, uptime — 4 u64 de contadores
                for _ in 0..4 {
                    get_u64(&state, &mut pos).map_err(SimError::Entity)?;
                }
                let crash_at = get_opt(&state, &mut pos).map_err(SimError::Entity)?;
                let recovered_at = get_opt(&state, &mut pos).map_err(SimError::Entity)?;
                sidecars.push(SidecarView {
                    entity_id: EntityId(id_raw),
                    health,
                    crash_at,
                    recovered_at,
                });
            }
            _ => {}
        }
    }
    Ok((gateway, sidecars))
}

// ============================================================================
// Invariantes del dominio infra (jueces automáticos, spec §4)
// ============================================================================

fn violation(inv: &str, universe: UniverseId, time: SimTime, details: String) -> InvariantViolation {
    InvariantViolation {
        invariant_name: inv.into(),
        universe,
        time,
        details,
    }
}

/// `task_completes_despite_node_loss` (spec §4): ninguna task puede quedar
/// Pending más de `limbo_ticks` — ni por partición ni por caída de nodo.
/// Reporta UNA vez por (universo, task) — el set es RefCell porque
/// `Invariant::check` es &self; el orden de checks es determinista.
pub struct TaskLimboInvariant {
    pub limbo_ticks: SimTime,
    reported: RefCell<HashSet<(UniverseId, u64)>>,
}

impl TaskLimboInvariant {
    pub fn new(limbo_ticks: SimTime) -> Self {
        Self {
            limbo_ticks,
            reported: RefCell::new(HashSet::new()),
        }
    }
}

impl Invariant for TaskLimboInvariant {
    fn name(&self) -> &str {
        "task_completes_despite_node_loss"
    }
    fn check(&self, time: SimTime, world: &WorldState) -> Option<InvariantViolation> {
        let (gateway, _) = parse_infra_state(&world.state_blob).ok()?;
        let gw = gateway?;
        let mut reported = self.reported.borrow_mut();
        for (task_id, submitted_at, status, _) in &gw.tasks {
            if *status != TaskStatus::Pending {
                continue;
            }
            if time.saturating_sub(*submitted_at) <= self.limbo_ticks {
                continue;
            }
            let key = (world.universe_id, *task_id);
            if reported.insert(key) {
                return Some(violation(
                    self.name(),
                    world.universe_id,
                    time,
                    format!(
                        "task {} en limbo hace {} ticks (asignada, sin resultado)",
                        task_id,
                        time.saturating_sub(*submitted_at)
                    ),
                ));
            }
        }
        None
    }
}

/// `recovery_time_under_threshold` (spec §4): si un sidecar crashea y sana,
/// `recovered_at - crash_at` debe ser < umbral. Una sola violación por
/// (universo, entidad).
pub struct NodeRecoveryInvariant {
    pub max_recovery_ticks: SimTime,
    reported: RefCell<HashSet<(UniverseId, u64)>>,
}

impl NodeRecoveryInvariant {
    pub fn new(max_recovery_ticks: SimTime) -> Self {
        Self {
            max_recovery_ticks,
            reported: RefCell::new(HashSet::new()),
        }
    }
}

impl Invariant for NodeRecoveryInvariant {
    fn name(&self) -> &str {
        "recovery_time_under_threshold"
    }
    fn check(&self, time: SimTime, world: &WorldState) -> Option<InvariantViolation> {
        let (_, sidecars) = parse_infra_state(&world.state_blob).ok()?;
        let mut reported = self.reported.borrow_mut();
        for sc in &sidecars {
            let (Some(crash), Some(recovered)) = (sc.crash_at, sc.recovered_at) else {
                continue;
            };
            if recovered <= crash {
                continue;
            }
            let recovery = recovered - crash;
            if recovery <= self.max_recovery_ticks {
                continue;
            }
            let key = (world.universe_id, sc.entity_id.0);
            if reported.insert(key) {
                return Some(violation(
                    self.name(),
                    world.universe_id,
                    time,
                    format!(
                        "entidad {} tardó {} ticks en recuperarse (umbral {})",
                        sc.entity_id.0, recovery, self.max_recovery_ticks
                    ),
                ));
            }
        }
        None
    }
}

/// Set de invariantes estándar del escenario infra.
pub fn infra_invariants() -> Vec<Box<dyn Invariant>> {
    vec![
        Box::new(TaskLimboInvariant::new(TASK_LIMBO_TICKS)),
        Box::new(NodeRecoveryInvariant::new(MAX_RECOVERY_TICKS)),
    ]
}

// ============================================================================
// Escenario base (spec §4)
// ============================================================================

/// Bridge factory para el escenario infra: EntityBridge con gateway +
/// N sidecars. El consumidor la clona por rama (los forks importan estado).
pub fn infra_bridge_factory(
    sidecar_ids: Vec<EntityId>,
) -> impl Fn(&str) -> Result<Box<dyn crate::bridge::SystemBridge>, SimError> {
    move |_branch| {
        let mut b = crate::bridge::EntityBridge::new();
        b.register(Box::new(GatewayEntity::new(GATEWAY_ID, sidecar_ids.clone())))?;
        for sid in &sidecar_ids {
            b.register(Box::new(SidecarEntity::new(*sid)))?;
        }
        Ok(Box::new(b))
    }
}

fn submit_events(until: SimTime) -> Vec<SimEvent> {
    let mut evs = Vec::new();
    let mut t = 0;
    while t <= until {
        evs.push(SimEvent::scripted(
            t,
            UniverseId(0),
            None,
            Some(GATEWAY_ID),
            Payload::Command {
                name: "task_submit".into(),
                // 16B de payload: en la rama saturation (bandwidth=4) todos
                // los submits se dropean → divergencia dramática y honesta.
                data: vec![0xAB; 16],
            },
        ));
        t += STEP;
    }
    // Tick final broadcast: dispara el chequeo de invariantes en el
    // horizonte — sin él, una task que entra en limbo DESPUÉS de la última
    // entrega nunca sería evaluada (cobertura deshonesta por omisión).
    evs.push(env_signal(UNTIL_TIME - 1, None, "tick"));
    evs
}

fn env_signal(at: SimTime, target: Option<EntityId>, kind: &str) -> SimEvent {
    SimEvent::scripted(
        at,
        UniverseId(0),
        None,
        target,
        Payload::EnvironmentSignal {
            kind: kind.into(),
            detail: String::new(),
        },
    )
}

/// Blob `initial_blob` para sembrar health real observada (fase 4,
/// AgentProbeBridge): serializa los SidecarEntity con el health dado —
/// `Down` para nodos caídos en producción, `Up`/`Degraded` para sanos.
/// El gateway NO se incluye: queda en default (estado vacío inicial).
///
/// Formato = EntityBridge: `count:u64` + por entidad `id:u64, len:u64,
/// state` donde state = snapshot_state() del SidecarEntity (50B).
/// `healths[i]` aplica al sidecar `sidecar_id(i)`; índices faltantes
/// quedan en default (Up) — mismo resultado que omitirlos.
pub fn infra_initial_blob(healths: &[SidecarHealth]) -> Vec<u8> {
    let mut out = Vec::with_capacity(8 + healths.len() * (16 + 50));
    out.extend_from_slice(&(healths.len() as u64).to_le_bytes());
    for (i, health) in healths.iter().enumerate() {
        // SidecarState::default() con health override — réplica exacta
        // de snapshot_state() para que load_state() lo acepte.
        let mut state = Vec::with_capacity(58);
        state.push(b'S');
        state.push(*health as u8);
        for _ in 0..4 {
            state.extend_from_slice(&0u64.to_le_bytes()); // completed/failed/last_event/uptime
        }
        // crash_at / recovered_at = None (u64::MAX) — un nodo caído en
        // producción no "crasheó" dentro de la simulación.
        state.extend_from_slice(&u64::MAX.to_le_bytes());
        state.extend_from_slice(&u64::MAX.to_le_bytes());
        out.extend_from_slice(&sidecar_id(i).0.to_le_bytes());
        out.extend_from_slice(&(state.len() as u64).to_le_bytes());
        out.extend_from_slice(&state);
    }
    out
}

/// Escenario what-if de resiliencia del swarm (spec §4). 4 ramas:
/// healthy / partition / saturation / node_loss — todas desde el mismo
/// snapshot raíz con los mismos estímulos de carga.
pub fn infra_scenario(seed: u64) -> ScenarioSpec {
    let submits = submit_events(SUBMIT_UNTIL);
    let sidecars = default_sidecar_ids();

    let mut partition_laws = UniverseLaws::healthy(seed);
    partition_laws.network.partition_windows = sidecars
        .iter()
        .map(|s| PartitionWindow {
            from: PARTITION_FROM,
            to: PARTITION_TO,
            a: GATEWAY_ID.0,
            b: s.0,
        })
        .collect();

    let mut saturation_laws = UniverseLaws::healthy(seed);
    saturation_laws.resources.max_bandwidth_bps = 4; // todo payload de 16B cae
    saturation_laws.network.base_latency = 2;

    let base = UniverseLaws::healthy(seed);

    let branch_events = |extra: Vec<SimEvent>| {
        let mut v = submits.clone();
        v.extend(extra);
        v
    };

    ScenarioSpec {
        name: "infra_resilience".into(),
        seed,
        start_time: 0,
        until_time: UNTIL_TIME,
        base_laws: base.clone(),
        initial_blob: Vec::new(),
        branches: vec![
            ScenarioBranch {
                name: "healthy".into(),
                laws: None,
                scripted_events: branch_events(vec![]),
            },
            ScenarioBranch {
                name: "partition".into(),
                laws: Some(partition_laws),
                scripted_events: branch_events(vec![]),
            },
            ScenarioBranch {
                name: "saturation".into(),
                laws: Some(saturation_laws),
                scripted_events: branch_events(vec![]),
            },
            ScenarioBranch {
                name: "node_loss".into(),
                laws: None,
                scripted_events: branch_events(vec![
                    env_signal(CRASH_AT, Some(sidecar_id(2)), "node_crash"),
                    env_signal(HEAL_AT, Some(sidecar_id(2)), "node_heal"),
                ]),
            },
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::SimulationLoop;
    use crate::runner::ScenarioRunner;

    fn run_scenario(seed: u64) -> (crate::runner::ScenarioResult, SimulationLoop) {
        let mut sim = SimulationLoop::new();
        for inv in infra_invariants() {
            sim.add_invariant(inv);
        }
        let spec = infra_scenario(seed);
        let factory = infra_bridge_factory(default_sidecar_ids());
        let result = ScenarioRunner::run(&mut sim, &spec, &factory).unwrap();
        (result, sim)
    }

    fn branch<'a>(result: &'a crate::runner::ScenarioResult, name: &str) -> &'a crate::telemetry::UniverseReport {
        // reports siguen el orden de spec.branches
        let spec = infra_scenario(result.seed);
        let idx = spec.branches.iter().position(|b| b.name == name).unwrap();
        &result.reports[idx]
    }

    #[test]
    fn scenario_is_deterministic() {
        let (r1, _) = run_scenario(42);
        let (r2, _) = run_scenario(42);
        assert_eq!(r1, r2);
    }

    #[test]
    fn healthy_branch_completes_all_tasks() {
        let (result, sim) = run_scenario(7);
        let healthy = branch(&result, "healthy");
        assert_eq!(healthy.violations.len(), 0, "healthy no debería violar: {:?}", healthy.violations);
        // 19 submits (t=0..90 step 5) — todos resueltos.
        let (_, u) = sim.universes.iter().next().unwrap();
        let (gw, _) = parse_infra_state(&u.world.state_blob).unwrap();
        let gw = gw.unwrap();
        assert_eq!(gw.submitted, gw.completed + gw.failed);
        assert_eq!(gw.completed, 19);
    }

    #[test]
    fn partition_branch_produces_divergence_and_limbo_findings() {
        let (result, _sim) = run_scenario(7);
        let part = branch(&result, "partition");
        // La partición dropea asignaciones → drops > 0 y tasks en limbo.
        assert!(part.dropped_events > 0, "partition debería dropear: {:?}", part);
        assert!(
            part.violations.iter().any(|v| v.invariant_name == "task_completes_despite_node_loss"),
            "se esperaba hallazgo de limbo: {:?}",
            part.violations
        );
        // Y difiere de healthy.
        assert!(result.diffs.len() >= 3);
    }

    #[test]
    fn node_loss_resolves_tasks_explicitly() {
        let (result, _sim) = run_scenario(7);
        let nl = branch(&result, "node_loss");
        // Tasks al sidecar caído fallan explícito — sin limbo nuevo.
        let limbo = nl
            .violations
            .iter()
            .filter(|v| v.invariant_name == "task_completes_despite_node_loss")
            .count();
        assert_eq!(limbo, 0, "node_loss no debería dejar limbo: {:?}", nl.violations);
    }

    #[test]
    fn saturation_branch_drops_most_load() {
        let (result, _sim) = run_scenario(7);
        let sat = branch(&result, "saturation");
        let healthy = branch(&result, "healthy");
        assert!(sat.dropped_events > healthy.dropped_events);
    }

    #[test]
    fn initial_blob_seeds_real_down_nodes() {
        // Fase 4 (AgentProbeBridge): health real observada → estado inicial.
        // Nodo 2 arranca Down en TODAS las ramas (snapshot raíz real).
        let healths = [
            SidecarHealth::Up,
            SidecarHealth::Up,
            SidecarHealth::Down,
            SidecarHealth::Up,
            SidecarHealth::Up,
        ];
        let mut spec = infra_scenario(7);
        spec.initial_blob = infra_initial_blob(&healths);
        let mut sim = SimulationLoop::new();
        for inv in infra_invariants() {
            sim.add_invariant(inv);
        }
        let factory = infra_bridge_factory(default_sidecar_ids());
        let result = ScenarioRunner::run(&mut sim, &spec, &factory).unwrap();

        for (i, rep) in result.reports.iter().enumerate() {
            let name = &spec.branches[i].name;
            let u = sim.universe(rep.universe).unwrap();
            let (_gw, sidecars) = parse_infra_state(&u.world.state_blob).unwrap();
            let node2 = sidecars.iter().find(|s| s.entity_id == sidecar_id(2)).unwrap();
            if name == "node_loss" {
                // La señal heal del escenario lo cura a mitad de corrida.
                assert_eq!(node2.health, SidecarHealth::Up, "node_loss sana el nodo");
            } else {
                assert_eq!(
                    node2.health,
                    SidecarHealth::Down,
                    "rama {} debería mantener el nodo sembrado caído",
                    name
                );
            }
        }
        // Y las tasks asignadas al nodo caído fallan explícito (no limbo)
        // en la rama healthy — el gateway hace round-robin, ~4 de 19.
        let healthy = branch(&result, "healthy");
        let idx = spec.branches.iter().position(|b| b.name == "healthy").unwrap();
        let u = sim.universe(result.reports[idx].universe).unwrap();
        let (gw, _) = parse_infra_state(&u.world.state_blob).unwrap();
        let gw = gw.unwrap();
        assert!(gw.failed >= 3, "healthy con nodo caído debe fallar tasks: {:?}", gw);
        assert_eq!(gw.submitted, gw.completed + gw.failed);
    }
}
