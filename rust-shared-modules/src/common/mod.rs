//! Common utilities and shared functionality
//!
//! This module provides shared utilities used across multiple services:
//! - In-memory storage structures
//! - Time-based validation
//! - Validation results
//! - Scoring utilities

pub mod auto_renew;
pub mod code_as_data;
pub mod fencing;
pub mod restart_budget;
pub mod di_builder;
pub mod dep_graph;
pub mod dirty_graph;
pub mod fsm;
pub mod generational;
pub mod hash_chain;
pub mod idempotency;
pub mod plugin_lifecycle;
pub mod provenance;
pub mod resilience;
pub mod single_flight;
pub mod utils;

pub use auto_renew::{AutoRenewLock, OnLost};
pub use code_as_data::{CodeArtifact, PatchOp, TransitionSpec};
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
pub use plugin_lifecycle::{
    boot_order, BootError, LifecycleError, PluginDescriptor, PluginEvent, PluginLifecycle,
    PluginState,
};
pub use provenance::{Provenance, ProvenanceHop, Provenanced};
pub use resilience::{
    Admission, BreakerConfig, CircuitBreaker, CircuitState, DeadLetterEntry, DeadLetterQueue,
    DenyReason, DlqReason, HierarchicalLimiter, LimiterConfig, Permit, PoisonTracker, Pushed,
};
pub use single_flight::SingleFlight;
pub use utils::{InMemoryStorage, ScoringUtils, TimeValidator, ValidationResult};
