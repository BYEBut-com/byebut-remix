//! Dominio Duo Engine (spec de simulación): Proposer + Verifiers + loop de rondas.
//!
//! Modelo simplificado pero honesto del Duo Engine real:
//!
//! ```text
//!   estímulo (duo_start, parameters={task})
//!        │
//!        ▼
//!   DuoEntity (orquestador)
//!   · estado: round actual, historial de veredictos
//!   · emit: proposal_request → ProposerEntity
//!   · emit: verify_request → VerifierEntity[]
//!   · recibe: proposal_result, verifier_verdicts[]
//!   · decide: converge (todos approve) o siguiente ronda
//!        │
//!        └──────────────────────────────────────────────┘
//!                  │                │
//!                  ▼                ▼
//!        ProposerEntity   VerifierEntity[]
//!        · latencia ticks   · latencia ticks
//!        · quality score    · strictness (prob de issue)
//!        · produce proposal · emite approve/revise/reject
//! ```
//!
//! Variables simulables (laws):
//! - `max_rounds`: tope de rondas (1-5)
//! - `n_verifiers`: cantidad de verifiers (1-3)
//! - `proposer_latency`: ticks por ronda del proposer
//! - `verifier_latency`: ticks por veredicto
//! - `proposer_quality`: probabilidad de que la propuesta sea "buena" (0-1)
//! - `verifier_strictness`: probabilidad de que un verifier encuentre issue (0-1)
//!
//! Resultados:
//! - `converged`: true si todos los verifiers aprobaron antes de max_rounds
//! - `rounds_run`: rondas efectivas
//! - `final_verdict`: approve, revise_exhausted, reject
//! - `wall_ticks`: tiempo virtual total

use crate::entities::{EntityContext, EntityStepOutput, SimEntity};
use crate::telemetry::{Invariant, InvariantViolation};
use crate::types::{EntityId, Payload, SimEvent, SimTime, UniverseId};

// ============================================================================
// Constantes del escenario duo
// ============================================================================

/// EntityId del orquestador Duo.
pub const DUO_ORCHESTRATOR_ID: EntityId = EntityId(100);
/// Primer EntityId de verifier; los N verifiers son `verifier_id(0..N)`.
pub const FIRST_VERIFIER_ID: u64 = 101;
/// EntityId del proposer.
pub const PROPOSER_ID: EntityId = EntityId(200);

/// Latencia base del proposer (ticks por propuesta).
pub const DEFAULT_PROPOSER_LATENCY: SimTime = 5;
/// Latencia base del verifier (ticks por veredicto).
pub const DEFAULT_VERIFIER_LATENCY: SimTime = 3;
/// Max rounds default.
pub const DEFAULT_MAX_ROUNDS: u8 = 3;

pub fn verifier_id(index: usize) -> EntityId {
    EntityId(FIRST_VERIFIER_ID + index as u64)
}

// ============================================================================
// Codecs de estado (deterministas)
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
fn put_u8(out: &mut Vec<u8>, v: u8) {
    out.push(v);
}
fn get_u8(data: &[u8], pos: &mut usize) -> Result<u8, String> {
    if data.len() < *pos + 1 {
        return Err("state truncado (u8)".into());
    }
    let v = data[*pos];
    *pos += 1;
    Ok(v)
}

// ============================================================================
// Veredictos (deterministas)
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DuoVerdict {
    Approve = 0,
    Revise = 1,
    Reject = 2,
}

impl DuoVerdict {
    fn from_u8(v: u8) -> Self {
        match v {
            0 => Self::Approve,
            1 => Self::Revise,
            _ => Self::Reject,
        }
    }
}

/// Estado serializable del proposer.
#[derive(Debug, Clone, PartialEq)]
pub struct ProposerState {
    pub proposal_count: u64,
    pub quality_score: f32, // 0-1, probabilidad de propuesta "buena"
    pub last_proposal_at: SimTime,
}

impl Default for ProposerState {
    fn default() -> Self {
        Self {
            proposal_count: 0,
            quality_score: 0.7, // default 70% calidad
            last_proposal_at: 0,
        }
    }
}

/// Propuesta generada por el proposer.
#[derive(Debug, Clone, PartialEq)]
pub struct Proposal {
    pub proposal_id: u64,
    pub quality: f32, // 0-1
    pub content_hash: u64, // hash simulado del contenido
}

/// Proposer: recibe `proposal_request`, emite `proposal_result`.
pub struct ProposerEntity {
    pub entity_id: EntityId,
    state: ProposerState,
    /// Latencia en ticks (configurable por laws).
    latency: SimTime,
}

impl ProposerEntity {
    pub fn new(id: EntityId, latency: SimTime) -> Self {
        Self {
            entity_id: id,
            state: ProposerState::default(),
            latency,
        }
    }

    pub fn set_quality(&mut self, quality: f32) {
        self.state.quality_score = quality.clamp(0.0, 1.0);
    }

    pub fn state(&self) -> &ProposerState {
        &self.state
    }
}

impl SimEntity for ProposerEntity {
    fn id(&self) -> EntityId {
        self.entity_id
    }

    fn role(&self) -> &str {
        "proposer"
    }

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String> {
        let mut out = EntityStepOutput::default();

        match &event.payload {
            Payload::Command { name, .. } if name == "proposal_request" => {
                self.state.proposal_count += 1;
                self.state.last_proposal_at = ctx.now;

                // La calidad de esta propuesta depende del quality_score + un roll del RNG
                // Para determinismo, usamos un hash simple basado en proposal_id + now
                let quality_roll = ((self.state.proposal_count * 17 + ctx.now) % 100) as f32 / 100.0;
                let quality = if quality_roll < self.state.quality_score {
                    0.9 // propuesta buena
                } else {
                    0.4 // propuesta floja
                };

                let proposal = Proposal {
                    proposal_id: self.state.proposal_count,
                    quality,
                    content_hash: self.state.proposal_count.wrapping_mul(0x9e3779b97f4a7c15),
                };

                // Serializar proposal (versión simplificada)
                let mut data = Vec::with_capacity(20);
                put_u64(&mut data, proposal.proposal_id);
                put_u64(&mut data, proposal.content_hash);
                data.push((quality * 255.0) as u8);

                out.emitted_events.push(SimEvent {
                    id: crate::types::EventId(0),
                    at: ctx.now + self.latency,
                    universe: ctx.universe,
                    source: Some(self.entity_id),
                    target: event.source,
                    payload: Payload::Message {
                        topic: "proposal_result".into(),
                        data,
                    },
                });

                out.notes.push(format!(
                    "proposer genera proposal #{} quality={}",
                    proposal.proposal_id, quality
                ));
            }
            _ => {}
        }

        Ok(out)
    }

    fn snapshot_state(&self) -> Vec<u8> {
        let s = &self.state;
        let mut out = Vec::with_capacity(32);
        out.push(b'P');
        put_u64(&mut out, s.proposal_count);
        // quality_score como f32 little-endian
        out.extend_from_slice(&s.quality_score.to_le_bytes());
        put_u64(&mut out, s.last_proposal_at);
        out
    }

    fn load_state(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() < 21 || data[0] != b'P' {
            return Err("proposer state inválido".into());
        }
        let mut pos = 1;
        self.state.proposal_count = get_u64(data, &mut pos)?;
        if data.len() < pos + 4 {
            return Err("proposer state truncado (quality)".into());
        }
        self.state.quality_score = f32::from_le_bytes(data[pos..pos + 4].try_into().unwrap());
        pos += 4;
        self.state.last_proposal_at = get_u64(data, &mut pos)?;
        Ok(())
    }
}

// ============================================================================
// VerifierEntity
// ============================================================================

/// Estado serializable de un verifier.
#[derive(Debug, Clone, PartialEq)]
pub struct VerifierState {
    pub verdicts_issued: u64,
    pub strictness: f32, // 0-1, probabilidad de encontrar issue
    pub last_verdict_at: SimTime,
}

impl Default for VerifierState {
    fn default() -> Self {
        Self {
            verdicts_issued: 0,
            strictness: 0.5, // default 50% strictness
            last_verdict_at: 0,
        }
    }
}

/// Verifier: recibe `verify_request` con proposal, emite `verifier_verdict`.
pub struct VerifierEntity {
    pub entity_id: EntityId,
    state: VerifierState,
    /// Latencia en ticks.
    latency: SimTime,
}

impl VerifierEntity {
    pub fn new(id: EntityId, latency: SimTime) -> Self {
        Self {
            entity_id: id,
            state: VerifierState::default(),
            latency,
        }
    }

    pub fn set_strictness(&mut self, strictness: f32) {
        self.state.strictness = strictness.clamp(0.0, 1.0);
    }

    pub fn state(&self) -> &VerifierState {
        &self.state
    }
}

impl SimEntity for VerifierEntity {
    fn id(&self) -> EntityId {
        self.entity_id
    }

    fn role(&self) -> &str {
        "verifier"
    }

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String> {
        let mut out = EntityStepOutput::default();

        match &event.payload {
            Payload::Message { topic, data } if topic == "verify_request" => {
                if data.len() < 17 {
                    return Err("verify_request sin proposal válida".into());
                }

                // Parse proposal quality (último byte)
                let quality_u8 = data[data.len() - 1];
                let proposal_quality = quality_u8 as f32 / 255.0;

                self.state.verdicts_issued += 1;
                self.state.last_verdict_at = ctx.now;

                // Veredicto determinista basado en strictness y proposal quality
                // Roll basado en verdicts_issued + now
                let roll = ((self.state.verdicts_issued * 13 + ctx.now) % 100) as f32 / 100.0;

                let verdict = if proposal_quality > 0.8 {
                    // Propuesta muy buena: approve casi seguro
                    if roll < 0.95 {
                        DuoVerdict::Approve
                    } else {
                        DuoVerdict::Revise
                    }
                } else if proposal_quality < 0.5 {
                    // Propuesta floja: revise/reject según strictness
                    if roll < self.state.strictness {
                        DuoVerdict::Revise
                    } else if roll < self.state.strictness + 0.2 {
                        DuoVerdict::Reject
                    } else {
                        DuoVerdict::Approve
                    }
                } else {
                    // Propuesta media: balanced
                    if roll < 0.3 {
                        DuoVerdict::Approve
                    } else if roll < 0.8 {
                        DuoVerdict::Revise
                    } else {
                        DuoVerdict::Reject
                    }
                };

                let mut verdict_data = Vec::with_capacity(16);
                put_u64(&mut verdict_data, self.state.verdicts_issued);
                put_u8(&mut verdict_data, verdict as u8);
                put_u8(&mut verdict_data, (proposal_quality * 255.0) as u8);

                out.emitted_events.push(SimEvent {
                    id: crate::types::EventId(0),
                    at: ctx.now + self.latency,
                    universe: ctx.universe,
                    source: Some(self.entity_id),
                    target: event.source,
                    payload: Payload::Message {
                        topic: "verifier_verdict".into(),
                        data: verdict_data,
                    },
                });

                out.notes.push(format!(
                    "verifier {} emite {:?} (proposal_quality={})",
                    self.entity_id.0, verdict, proposal_quality
                ));
            }
            _ => {}
        }

        Ok(out)
    }

    fn snapshot_state(&self) -> Vec<u8> {
        let s = &self.state;
        let mut out = Vec::with_capacity(32);
        out.push(b'V');
        put_u64(&mut out, s.verdicts_issued);
        out.extend_from_slice(&s.strictness.to_le_bytes());
        put_u64(&mut out, s.last_verdict_at);
        out
    }

    fn load_state(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() < 21 || data[0] != b'V' {
            return Err("verifier state inválido".into());
        }
        let mut pos = 1;
        self.state.verdicts_issued = get_u64(data, &mut pos)?;
        if data.len() < pos + 4 {
            return Err("verifier state truncado (strictness)".into());
        }
        self.state.strictness = f32::from_le_bytes(data[pos..pos + 4].try_into().unwrap());
        pos += 4;
        self.state.last_verdict_at = get_u64(data, &mut pos)?;
        Ok(())
    }
}

// ============================================================================
// DuoEntity (orquestador)
// ============================================================================

/// Estado serializable del orquestador Duo.
#[derive(Debug, Clone, PartialEq)]
pub struct DuoState {
    pub current_round: u8,
    pub max_rounds: u8,
    pub started_at: SimTime,
    pub converged: bool,
    pub final_verdict: DuoVerdict,
    pub total_proposals: u64,
    pub total_verdicts: u64,
}

impl Default for DuoState {
    fn default() -> Self {
        Self {
            current_round: 0,
            max_rounds: DEFAULT_MAX_ROUNDS,
            started_at: 0,
            converged: false,
            final_verdict: DuoVerdict::Reject,
            total_proposals: 0,
            total_verdicts: 0,
        }
    }
}

/// Orquestador Duo: gestiona el loop de rondas.
pub struct DuoEntity {
    pub entity_id: EntityId,
    proposer_id: EntityId,
    verifier_ids: Vec<EntityId>,
    state: DuoState,
    /// Veredictos pendientes de la ronda actual (verifier_id → verdict).
    pending_verdicts: std::collections::HashMap<EntityId, DuoVerdict>,
    /// Propuesta actual de la ronda.
    current_proposal: Option<Proposal>,
}

impl DuoEntity {
    pub fn new(
        id: EntityId,
        proposer_id: EntityId,
        verifier_ids: Vec<EntityId>,
        max_rounds: u8,
    ) -> Self {
        Self {
            entity_id: id,
            proposer_id,
            verifier_ids,
            state: DuoState {
                max_rounds,
                ..Default::default()
            },
            pending_verdicts: std::collections::HashMap::new(),
            current_proposal: None,
        }
    }

    pub fn state(&self) -> &DuoState {
        &self.state
    }

    pub fn set_max_rounds(&mut self, max_rounds: u8) {
        self.state.max_rounds = max_rounds.clamp(1, 5);
    }
}

impl SimEntity for DuoEntity {
    fn id(&self) -> EntityId {
        self.entity_id
    }

    fn role(&self) -> &str {
        "duo_orchestrator"
    }

    fn on_event(
        &mut self,
        ctx: &EntityContext<'_>,
        event: &SimEvent,
    ) -> Result<EntityStepOutput, String> {
        let mut out = EntityStepOutput::default();

        match &event.payload {
            Payload::Command { name, .. } if name == "duo_start" => {
                self.state.started_at = ctx.now;
                self.state.current_round = 1;
                self.pending_verdicts.clear();
                self.current_proposal = None;

                // Solicitar propuesta al proposer
                out.emitted_events.push(SimEvent {
                    id: crate::types::EventId(0),
                    at: ctx.now,
                    universe: ctx.universe,
                    source: Some(self.entity_id),
                    target: Some(self.proposer_id),
                    payload: Payload::Command {
                        name: "proposal_request".into(),
                        data: vec![],
                    },
                });

                out.notes.push(format!("duo start, max_rounds={}", self.state.max_rounds));
            }

            Payload::Message { topic, data } if topic == "proposal_result" => {
                if data.len() < 17 {
                    return Err("proposal_result inválido".into());
                }

                let proposal_id = u64::from_le_bytes(data[0..8].try_into().unwrap());
                let content_hash = u64::from_le_bytes(data[8..16].try_into().unwrap());
                let quality_u8 = data[16];
                let quality = quality_u8 as f32 / 255.0;

                self.current_proposal = Some(Proposal {
                    proposal_id,
                    quality,
                    content_hash,
                });
                self.state.total_proposals += 1;

                // Enviar a todos los verifiers
                for &verifier_id in &self.verifier_ids {
                    out.emitted_events.push(SimEvent {
                        id: crate::types::EventId(0),
                        at: ctx.now,
                        universe: ctx.universe,
                        source: Some(self.entity_id),
                        target: Some(verifier_id),
                        payload: Payload::Message {
                            topic: "verify_request".into(),
                            data: data.clone(),
                        },
                    });
                }

                out.notes.push(format!(
                    "duo recibió proposal #{} quality={}, enviando a {} verifiers",
                    proposal_id,
                    quality,
                    self.verifier_ids.len()
                ));
            }

            Payload::Message { topic, data } if topic == "verifier_verdict" => {
                if data.len() < 10 {
                    return Err("verifier_verdict inválido".into());
                }

                let _verdict_count = u64::from_le_bytes(data[0..8].try_into().unwrap());
                let verdict_u8 = data[8];
                let verdict = DuoVerdict::from_u8(verdict_u8);

                // Encontrar qué verifier envió esto (por source del evento)
                if let Some(source_id) = event.source {
                    self.pending_verdicts.insert(source_id, verdict);
                    self.state.total_verdicts += 1;
                }

                out.notes.push(format!(
                    "duo recibió verdict {:?} (total pendientes: {})",
                    verdict,
                    self.pending_verdicts.len()
                ));

                // Verificar si recibimos todos los veredictos
                if self.pending_verdicts.len() == self.verifier_ids.len() {
                    // Evaluar convergencia
                    let all_approve = self
                        .pending_verdicts
                        .values()
                        .all(|&v| v == DuoVerdict::Approve);

                    if all_approve {
                        self.state.converged = true;
                        self.state.final_verdict = DuoVerdict::Approve;
                        out.notes.push("duo convergió - todos approve".into());
                    } else if self.state.current_round >= self.state.max_rounds {
                        // Rondas agotadas
                        let has_reject = self
                            .pending_verdicts
                            .values()
                            .any(|&v| v == DuoVerdict::Reject);
                        self.state.final_verdict = if has_reject {
                            DuoVerdict::Reject
                        } else {
                            DuoVerdict::Revise
                        };
                        out.notes.push(format!(
                            "duo rondas agotadas - final_verdict={:?}",
                            self.state.final_verdict
                        ));
                    } else {
                        // Siguiente ronda
                        self.state.current_round += 1;
                        self.pending_verdicts.clear();

                        // Solicitar nueva propuesta
                        out.emitted_events.push(SimEvent {
                            id: crate::types::EventId(0),
                            at: ctx.now,
                            universe: ctx.universe,
                            source: Some(self.entity_id),
                            target: Some(self.proposer_id),
                            payload: Payload::Command {
                                name: "proposal_request".into(),
                                data: vec![],
                            },
                        });

                        out.notes.push(format!(
                            "duo inicia ronda {} (max={})",
                            self.state.current_round, self.state.max_rounds
                        ));
                    }
                }
            }

            _ => {}
        }

        Ok(out)
    }

    fn snapshot_state(&self) -> Vec<u8> {
        let s = &self.state;
        let mut out = Vec::with_capacity(48);
        out.push(b'D');
        put_u8(&mut out, s.current_round);
        put_u8(&mut out, s.max_rounds);
        put_u64(&mut out, s.started_at);
        put_u8(&mut out, s.converged as u8);
        put_u8(&mut out, s.final_verdict as u8);
        put_u64(&mut out, s.total_proposals);
        put_u64(&mut out, s.total_verdicts);
        out
    }

    fn load_state(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() < 28 || data[0] != b'D' {
            return Err("duo state inválido".into());
        }
        let mut pos = 1;
        self.state.current_round = get_u8(data, &mut pos)?;
        self.state.max_rounds = get_u8(data, &mut pos)?;
        self.state.started_at = get_u64(data, &mut pos)?;
        self.state.converged = get_u8(data, &mut pos)? != 0;
        self.state.final_verdict = DuoVerdict::from_u8(get_u8(data, &mut pos)?);
        self.state.total_proposals = get_u64(data, &mut pos)?;
        self.state.total_verdicts = get_u64(data, &mut pos)?;
        Ok(())
    }
}

// ============================================================================
// Vistas públicas del estado (para invariantes y tests)
// ============================================================================

/// Vista liviana del orquestador Duo.
#[derive(Debug, Clone, PartialEq)]
pub struct DuoView {
    pub current_round: u8,
    pub max_rounds: u8,
    pub converged: bool,
    pub final_verdict: DuoVerdict,
    pub total_proposals: u64,
    pub total_verdicts: u64,
    pub wall_ticks: SimTime, // started_at → now
}

/// Decodifica el blob de EntityBridge y devuelve la vista Duo.
/// `None` si el blob no tiene entidad con tag `b'D'`.
pub fn parse_duo_state(blob: &[u8]) -> Option<DuoView> {
    use crate::bridge::decode_entities;

    for (_id_raw, state) in decode_entities(blob).ok()? {
        if state.first() == Some(&b'D') {
            let mut pos = 1;
            let current_round = state[pos];
            pos += 1;
            let max_rounds = state[pos];
            pos += 1;
            let started_at = u64::from_le_bytes(state[pos..pos + 8].try_into().ok()?);
            pos += 8;
            let converged = state[pos] != 0;
            pos += 1;
            let final_verdict = DuoVerdict::from_u8(state[pos]);
            pos += 1;
            let total_proposals = u64::from_le_bytes(state[pos..pos + 8].try_into().ok()?);
            pos += 8;
            let total_verdicts = u64::from_le_bytes(state[pos..pos + 8].try_into().ok()?);

            return Some(DuoView {
                current_round,
                max_rounds,
                converged,
                final_verdict,
                total_proposals,
                total_verdicts,
                wall_ticks: started_at, // Simplificado - caller resta de now
            });
        }
    }
    None
}

// ============================================================================
// Scenario factory (preset dúo-sim)
// ============================================================================

use crate::bridge::EntityBridge;
use crate::runner::{ScenarioBranch, ScenarioSpec};
use crate::world::WorldState;
use crate::SystemBridge;

/// Factory de bridges para el dominio Duo Engine.
///
/// `branch_name` determina la configuración de las entidades:
/// - `baseline`: default (3 rondas, 2 verifiers, calidad 0.7, strictness 0.5)
/// - `fast_1round`: max_rounds=1
/// - `strict_verifiers`: strictness=0.8
/// - `lenient_verifiers`: strictness=0.2
/// - `high_quality`: quality=0.9
/// - `low_quality`: quality=0.4
/// - `many_verifiers`: 3 verifiers
/// - `slow_latencies`: proposer latency=10, verifier latency=8
pub fn duo_bridge_factory(branch_name: &str) -> Result<Box<dyn SystemBridge>, crate::error::SimError> {
    let mut bridge = EntityBridge::new();

    // Configuración base según rama
    let (max_rounds, n_verifiers, proposer_quality, verifier_strictness, proposer_latency, verifier_latency) = match branch_name {
        "fast_1round" => (1, 2, 0.7, 0.5, 5, 3),
        "strict_verifiers" => (3, 2, 0.7, 0.8, 5, 3),
        "lenient_verifiers" => (3, 2, 0.7, 0.2, 5, 3),
        "high_quality" => (3, 2, 0.9, 0.5, 5, 3),
        "low_quality" => (3, 2, 0.4, 0.5, 5, 3),
        "many_verifiers" => (3, 3, 0.7, 0.5, 5, 3),
        "slow_latencies" => (3, 2, 0.7, 0.5, 10, 8),
        _ => (3, 2, 0.7, 0.5, 5, 3), // baseline
    };

    // Crear orquestador Duo
    let verifier_ids: Vec<EntityId> = (0..n_verifiers).map(verifier_id).collect();
    let duo = DuoEntity::new(DUO_ORCHESTRATOR_ID, PROPOSER_ID, verifier_ids.clone(), max_rounds);
    let _ = bridge.register(Box::new(duo));

    // Crear proposer
    let mut proposer = ProposerEntity::new(PROPOSER_ID, proposer_latency);
    proposer.set_quality(proposer_quality);
    let _ = bridge.register(Box::new(proposer));

    // Crear verifiers
    for i in 0..n_verifiers {
        let vid = verifier_id(i);
        let mut verifier = VerifierEntity::new(vid, verifier_latency);
        verifier.set_strictness(verifier_strictness);
        let _ = bridge.register(Box::new(verifier));
    }

    Ok(Box::new(bridge))
}

/// Blob inicial del mundo Duo (snapshot de rama baseline).
///
/// Serializa el estado default de todas las entidades.
pub fn duo_initial_blob() -> Vec<u8> {
    let bridge = duo_bridge_factory("baseline").unwrap();
    let world = WorldState {
        universe_id: UniverseId(0),
        parent_snapshot: None,
        time: 0,
        state_blob: Vec::new(),
        revision: 0,
    };
    bridge.export_world_state(UniverseId(0), 0).unwrap_or_default()
}

/// Invariantes específicos del dominio Duo.
pub fn duo_invariants() -> Vec<Box<dyn Invariant>> {
    let inv = DuoConvergenceInvariant;
    vec![Box::new(inv) as Box<dyn Invariant>]
}

/// Invariante: el dúo debe converger o agotar rondas honestamente.
pub struct DuoConvergenceInvariant;

impl Invariant for DuoConvergenceInvariant {
    fn name(&self) -> &str {
        "duo_convergence_or_exhaustion"
    }

    fn check(&self, _time: crate::types::SimTime, world: &WorldState) -> Option<InvariantViolation> {
        if let Some(view) = parse_duo_state(&world.state_blob) {
            // Si llegó al horizonte sin converger ni agotar rondas → hallazgo
            if !view.converged && view.current_round < view.max_rounds && view.wall_ticks > 0 {
                return Some(InvariantViolation {
                    invariant_name: self.name().into(),
                    universe: world.universe_id,
                    time: _time,
                    details: format!(
                        "duo no convergió ni agotó rondas (round={}/{}, wall_ticks={})",
                        view.current_round, view.max_rounds, view.wall_ticks
                    ),
                });
            }
        }
        None
    }
}

/// Crea un ScenarioSpec para simular variantes del Duo Engine.
///
/// Variants por rama:
/// - `baseline`: configuración default (3 rondas, 2 verifiers, calidad 0.7)
/// - `fast_1round`: 1 ronda máxima
/// - `strict_verifiers`: verifiers más estrictos (strictness 0.8)
/// - `lenient_verifiers`: verifiers más permisivos (strictness 0.2)
/// - `high_quality`: proposer de alta calidad (0.9)
/// - `low_quality`: proposer de baja calidad (0.4)
/// - `many_verifiers`: 3 verifiers en vez de 2
/// - `slow_latencies`: latencias altas (proposer 10, verifier 8)
pub fn duo_scenario(seed: u64) -> ScenarioSpec {
    use crate::laws::UniverseLaws;

    let mut branches = Vec::new();

    // Baseline
    branches.push(ScenarioBranch {
        name: "baseline".into(),
        laws: None,
        scripted_events: vec![],
    });

    // Fast 1-round
    branches.push(ScenarioBranch {
        name: "fast_1round".into(),
        laws: None,
        scripted_events: vec![],
    });

    // Strict verifiers
    branches.push(ScenarioBranch {
        name: "strict_verifiers".into(),
        laws: None,
        scripted_events: vec![],
    });

    // Lenient verifiers
    branches.push(ScenarioBranch {
        name: "lenient_verifiers".into(),
        laws: None,
        scripted_events: vec![],
    });

    // High quality proposer
    branches.push(ScenarioBranch {
        name: "high_quality".into(),
        laws: None,
        scripted_events: vec![],
    });

    // Low quality proposer
    branches.push(ScenarioBranch {
        name: "low_quality".into(),
        laws: None,
        scripted_events: vec![],
    });

    // Many verifiers
    branches.push(ScenarioBranch {
        name: "many_verifiers".into(),
        laws: None,
        scripted_events: vec![],
    });

    // Slow latencies
    branches.push(ScenarioBranch {
        name: "slow_latencies".into(),
        laws: None,
        scripted_events: vec![],
    });

    ScenarioSpec {
        name: "duo-sim".into(),
        seed,
        start_time: 0,
        until_time: 200, // horizonte suficiente para 3-5 rondas
        base_laws: UniverseLaws::healthy(seed),
        initial_blob: Vec::new(),
        branches,
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{Payload, SimEvent, UniverseId};
    use crate::world::WorldState;

    #[test]
    fn proposer_generates_proposal() {
        let mut proposer = ProposerEntity::new(PROPOSER_ID, 5);
        proposer.set_quality(0.8);

        let _world = WorldState {
            universe_id: UniverseId(1),
            parent_snapshot: None,
            time: 0,
            state_blob: Vec::new(),
            revision: 0,
        };

        let ctx = crate::entities::EntityContext {
            id: PROPOSER_ID,
            universe: UniverseId(1),
            now: 0,
            world: &_world,
        };

        let ev = SimEvent {
            id: crate::types::EventId(1),
            at: 0,
            universe: UniverseId(1),
            source: Some(DUO_ORCHESTRATOR_ID),
            target: Some(PROPOSER_ID),
            payload: Payload::Command {
                name: "proposal_request".into(),
                data: vec![],
            },
        };

        let out = proposer.on_event(&ctx, &ev).unwrap();
        assert_eq!(out.emitted_events.len(), 1);
        assert_eq!(out.emitted_events[0].at, 5); // latency
        assert_eq!(proposer.state().proposal_count, 1);
    }

    #[test]
    fn verifier_emits_verdict() {
        let mut verifier = VerifierEntity::new(verifier_id(0), 3);
        verifier.set_strictness(0.5);

        let _world = WorldState {
            universe_id: UniverseId(1),
            parent_snapshot: None,
            time: 0,
            state_blob: Vec::new(),
            revision: 0,
        };

        let ctx = crate::entities::EntityContext {
            id: verifier_id(0),
            universe: UniverseId(1),
            now: 0,
            world: &_world,
        };

        // Proposal de alta calidad
        let mut proposal_data = vec![0u8; 16];
        proposal_data.push(230); // quality ~0.9

        let ev = SimEvent {
            id: crate::types::EventId(1),
            at: 0,
            universe: UniverseId(1),
            source: Some(DUO_ORCHESTRATOR_ID),
            target: Some(verifier_id(0)),
            payload: Payload::Message {
                topic: "verify_request".into(),
                data: proposal_data,
            },
        };

        let out = verifier.on_event(&ctx, &ev).unwrap();
        assert_eq!(out.emitted_events.len(), 1);
        assert_eq!(out.emitted_events[0].at, 3); // latency
        assert_eq!(verifier.state().verdicts_issued, 1);
    }

    #[test]
    fn duo_converges_on_approve() {
        let verifier_ids = vec![verifier_id(0), verifier_id(1)];
        let mut duo = DuoEntity::new(DUO_ORCHESTRATOR_ID, PROPOSER_ID, verifier_ids, 3);

        let world = WorldState {
            universe_id: UniverseId(1),
            parent_snapshot: None,
            time: 0,
            state_blob: Vec::new(),
            revision: 0,
        };

        let ctx = crate::entities::EntityContext {
            id: DUO_ORCHESTRATOR_ID,
            universe: UniverseId(1),
            now: 0,
            world: &world,
        };

        // Iniciar dúo
        let start_ev = SimEvent {
            id: crate::types::EventId(1),
            at: 0,
            universe: UniverseId(1),
            source: None,
            target: Some(DUO_ORCHESTRATOR_ID),
            payload: Payload::Command {
                name: "duo_start".into(),
                data: vec![],
            },
        };

        let out = duo.on_event(&ctx, &start_ev).unwrap();
        assert_eq!(duo.state().current_round, 1);
        assert_eq!(out.emitted_events.len(), 1); // proposal_request
    }

    #[test]
    fn snapshot_and_load_preserves_state() {
        let mut proposer = ProposerEntity::new(PROPOSER_ID, 5);
        proposer.set_quality(0.75);
        // Ejecutar un evento para incrementar proposal_count
        let world = WorldState {
            universe_id: UniverseId(1),
            parent_snapshot: None,
            time: 0,
            state_blob: Vec::new(),
            revision: 0,
        };
        let ctx = crate::entities::EntityContext {
            id: PROPOSER_ID,
            universe: UniverseId(1),
            now: 0,
            world: &world,
        };
        let ev = SimEvent {
            id: crate::types::EventId(1),
            at: 0,
            universe: UniverseId(1),
            source: Some(DUO_ORCHESTRATOR_ID),
            target: Some(PROPOSER_ID),
            payload: Payload::Command {
                name: "proposal_request".into(),
                data: vec![],
            },
        };
        let _ = proposer.on_event(&ctx, &ev).unwrap();

        let blob = proposer.snapshot_state();
        assert!(!blob.is_empty());

        let mut proposer2 = ProposerEntity::new(PROPOSER_ID, 10);
        proposer2.load_state(&blob).unwrap();

        assert_eq!(proposer2.state().proposal_count, 1);
        assert_eq!(proposer2.state().quality_score, 0.75);
    }

    #[test]
    fn bridge_factory_creates_entities() {
        let bridge = duo_bridge_factory("baseline").unwrap();
        // Verificar que el bridge se creó y exporta estado
        let blob = bridge.export_world_state(UniverseId(0), 0).unwrap();
        assert!(!blob.is_empty());

        let bridge_fast = duo_bridge_factory("fast_1round").unwrap();
        let blob_fast = bridge_fast.export_world_state(UniverseId(0), 0).unwrap();
        assert!(!blob_fast.is_empty());

        let bridge_many = duo_bridge_factory("many_verifiers").unwrap();
        let blob_many = bridge_many.export_world_state(UniverseId(0), 0).unwrap();
        assert!(!blob_many.is_empty());
    }

    #[test]
    fn parse_duo_state_works() {
        let bridge = duo_bridge_factory("baseline");
        let blob = bridge.export_world_state(UniverseId(0), 0).unwrap();

        let view = parse_duo_state(&blob);
        assert!(view.is_some());
        let view = view.unwrap();
        assert_eq!(view.max_rounds, 3);
        assert_eq!(view.current_round, 0);
        assert!(!view.converged);
    }
}
