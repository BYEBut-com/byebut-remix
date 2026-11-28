//! Common utilities and shared functionality
//!
//! This module provides shared utilities used across multiple services:
//! - In-memory storage structures
//! - Time-based validation
//! - Validation results
//! - Scoring utilities

pub mod auto_renew;
pub mod calibration;
pub mod code_as_data;
pub mod failure_propagator;
pub mod fencing;
pub mod restart_budget;
pub mod di_builder;
pub mod dep_graph;
pub mod dirty_graph;
pub mod fsm;
pub mod generational;
pub mod hash_chain;
pub mod idempotency;
pub mod lifecycle;
pub mod plugin_lifecycle;
pub mod posteriors;
pub mod provenance;
pub mod resilience;
pub mod saga;
pub mod single_flight;
pub mod utils;
pub mod vector_clock;

pub use auto_renew::{AutoRenewLock, OnLost};
pub use calibration::{
    BrierDriftDetector, BrierIncremental, CalibrationBuckets, Prediction, PredictionLedger,
};
pub use code_as_data::{CodeArtifact, PatchOp, TransitionSpec};
pub use failure_propagator::{FailurePropagator, TaskState as PropagatedTaskState};
pub use fencing::{
    AcquireError, Clock, FencingLease, FencingToken, LeaseError, LeaseManager, SystemClock,
};
pub use di_builder::{DiPresent, Missing, Present};
pub use dep_graph::{DependencyGraph, TopoError};
pub use dirty_graph::DirtyGraph;
pub use fsm::{Fsm, FsmBuildError, FsmSpec, FireError, Guard, Transition};
pub use generational::{GenerationalHandle, GenerationalSlab};
pub use restart_budget::{Lcg as RestartLcg, RestartBudget, RestartPolicy};
pub use hash_chain::{chain_from_jsonl_lines, genesis_hash, HashChain, HashChainEntry, ChainBreak};
pub use idempotency::{BeginResult, IdempotencyStore};
pub use lifecycle::{
    agent_task_specs, canonical_spec, mission_specs, plugin_specs, SpecFireError, SpecMachine,
    TraceEntry,
};
pub use plugin_lifecycle::{
    boot_order, BootError, LifecycleError, PluginDescriptor, PluginEvent, PluginLifecycle,
    PluginState,
};
pub use posteriors::{BetaBernoulli, NormalNormal};
pub use provenance::{Provenance, ProvenanceHop, Provenanced};
pub use resilience::{
    Admission, BreakerConfig, CircuitBreaker, CircuitState, DeadLetterEntry, DeadLetterQueue,
    DenyReason, DlqReason, HierarchicalLimiter, LimiterConfig, Permit, PoisonTracker, Pushed,
};
pub use saga::{Orchestrator, RetrySaga, Step};
pub use single_flight::SingleFlight;
pub use utils::{InMemoryStorage, ScoringUtils, TimeValidator, ValidationResult};
pub use vector_clock::{CausalEvent, CausalLog, VectorClock, VectorOrder};
