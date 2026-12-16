//! rust-sim-engine — motor de simulación de eventos discretos determinista
//! con ramificación de universos (forks de estado).
//!
//! Spec: `docs/UNIVERSE_SIM_SPEC.md`. Contrato duro (§3 del spec):
//! - Determinismo: mismo `ScenarioSpec` + seed → `ScenarioResult` idéntico.
//! - Sin I/O: el crate no abre sockets, no lee disco, no usa tokio.
//! - Todo estado mutable vive en `SimulationLoop`/`UniverseRuntime` o en el
//!   bridge — prohibido estado global.
//! - IDs y tiempos son `u64`; `f64` solo en leyes/payloads.
//!
//! Consumidor primario: `rust-prediction-sidecar` (:8087) — fase 3.

pub mod bridge;
pub mod duo;
pub mod engine;
pub mod entities;
pub mod error;
pub mod infra;
pub mod laws;
pub mod rng;
pub mod runner;
pub mod telemetry;
pub mod types;
pub mod world;

pub use bridge::{EntityBridge, LocalQueueBridge, SystemBridge};
pub use duo::{
    duo_bridge_factory, duo_initial_blob, duo_invariants, duo_scenario, parse_duo_state,
    verifier_id, DEFAULT_MAX_ROUNDS, DEFAULT_PROPOSER_LATENCY, DEFAULT_VERIFIER_LATENCY,
    DUO_ORCHESTRATOR_ID, FIRST_VERIFIER_ID, PROPOSER_ID, DuoConvergenceInvariant, DuoEntity,
    DuoState, DuoVerdict, DuoView, Proposal, ProposerEntity, ProposerState, VerifierEntity,
    VerifierState,
};
pub use engine::{SimulationLoop, UniverseRuntime};
pub use infra::{
    default_sidecar_ids, infra_bridge_factory, infra_invariants, infra_initial_blob, infra_scenario,
    parse_infra_state,
    sidecar_id, GatewayEntity, GatewayState, GatewayView, NodeRecoveryInvariant, SidecarEntity,
    SidecarHealth, SidecarState, SidecarView, TaskLimboInvariant, TaskRecord, TaskStatus,
    GATEWAY_ID, N_SIDECARS,
};
pub use entities::{EntityContext, EntityStepOutput, SimEntity, StubEntity};
pub use error::{limits, SimError};
pub use laws::{LawDecision, LawsEngine, NetworkLaw, ResourceLaw, UniverseLaws};
pub use rng::DeterministicRng;
pub use runner::{BridgeFactory, ScenarioBranch, ScenarioResult, ScenarioRunner, ScenarioSpec};
pub use telemetry::{
    compare_reports, Invariant, InvariantViolation, TraceKind, TraceRecord, UniverseReport,
    UniverseTelemetry,
};
pub use types::{EntityId, EventId, Payload, Seed, SimEvent, SimTime, SnapshotId, UniverseId};
pub use world::{UniverseDiff, WorldState};
