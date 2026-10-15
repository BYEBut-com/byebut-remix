//! Blockchain Module — ByeBut Chain L1 Consensus & Validation
//!
//! This module contains the Proof-of-Impact consensus engine, block structure,
//! and Merkle Patricia Trie for ByeBut Chain L1.
//!
//! ## Core Components
//!
//! - **ConsensusEngine**: Proof-of-Impact consensus with validator selection
//! - **Block**: Full block structure with impact proofs and validator signatures
//! - **MerklePatriciaTrie**: State tree with membership proofs
//! - **ImpactProof**: Cryptographic proofs with HMAC-SHA256 signatures
//!
//! ## Integration Points
//!
//! - `co2_tracker`: Provides carbon and energy impact data
//! - `esg_reporting_engine`: Provides ESG compliance scores
//! - `devices_unified` table: Device fingerprints and ownership binding
//!
//! ## Performance Targets
//!
//! - Block time: 100ms target (soft)
//! - Time-to-finality: <1000ms (hard)
//! - Block serialization: <10ms
//! - Merkle proof generation: <5ms

pub mod block;
pub mod consensus_engine;
pub mod impact_proof;
pub mod merkle_patricia_trie;

pub use block::{Block, BlockHeader, CompactBlock, BlockError, BlockBuilder};
pub use consensus_engine::{
    BlockProposal, ConsensusConfig, ConsensusError, ConsensusObserver, ImpactProof, ImpactScore,
    ImpactType, ProofOfImpactConsensus, SybilCluster, ValidatorInfo, Result,
};
pub use impact_proof::{BlockImpactProof, derive_device_secret, merkle_root_impact_proofs};
pub use merkle_patricia_trie::{MerklePatriciaTrie, TrieNode};
