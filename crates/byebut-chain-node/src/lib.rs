//! ByeBut Chain Node — Core Blockchain Implementation
//!
//! This crate implements the core components of ByeBut Chain L1:
//! - Block structure with Proof-of-Impact (PoI)
//! - Consensus engine for PoI validation
//! - Mempool for transactions and impact records
//!
//! # Architecture
//!
//! The node is designed around Proof-of-Impact consensus:
//! - Validators must demonstrate real impact (CO2 saved, screen time reduced)
//! - Block validation includes Ed25519 signatures and impact certificate verification
//! - Zero gas fees, carbon-negative operation
//!
//! # Modules
//!
//! - [`block`] - Block and BlockHeader structures
//! - [`consensus`] - Proof-of-Impact consensus engine
//! - [`mempool`] - Concurrent transaction mempool
//! - [`transaction`] - Transaction types (Transfer, Mint, RecordImpact)

pub mod block;
pub mod consensus;
pub mod mempool;
pub mod transaction;

#[cfg(test)]
mod integration_test;

pub use block::{Block, BlockHeader, ImpactProof};
pub use consensus::{ConsensusEngine, ConsensusError, ValidationResult};
pub use mempool::{Mempool, MempoolError};
pub use transaction::{Transaction, TransactionType, ImpactType, Methodology};
