//! Common utilities and shared functionality
//!
//! This module provides shared utilities used across multiple services:
//! - In-memory storage structures
//! - Time-based validation
//! - Validation results
//! - Scoring utilities

pub mod auto_renew;
pub mod fencing;
pub mod restart_budget;
pub mod di_builder;
pub mod generational;
pub mod hash_chain;
pub mod single_flight;
pub mod utils;

pub use auto_renew::{AutoRenewLock, OnLost};
pub use fencing::{
    AcquireError, Clock, FencingLease, FencingToken, LeaseError, LeaseManager, SystemClock,
};
pub use di_builder::{DiPresent, Missing, Present};
pub use generational::{GenerationalHandle, GenerationalSlab};
pub use restart_budget::{Lcg as RestartLcg, RestartBudget, RestartPolicy};
pub use hash_chain::{chain_from_jsonl_lines, genesis_hash, HashChain, HashChainEntry, ChainBreak};
pub use single_flight::SingleFlight;
pub use utils::{InMemoryStorage, ScoringUtils, TimeValidator, ValidationResult};
