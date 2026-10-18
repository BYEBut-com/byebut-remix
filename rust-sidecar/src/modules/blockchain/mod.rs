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
pub mod crypto_batch;
pub mod genesis;
pub mod impact_proof;
pub mod memtable;
pub mod merkle_patricia_trie;
pub mod p2p_network;
pub mod parallel_executor;
pub mod rpc_server;
pub mod state_db;
pub mod wasm_vm;

pub use block::{Block, BlockBuilder, BlockError, BlockHeader, CompactBlock};
pub use consensus_engine::{
    BlockProposal, ConsensusConfig, ConsensusError, ConsensusObserver, ImpactProof, ImpactScore,
    ImpactType, ProofOfImpactConsensus, Result, SybilCluster, ValidatorInfo,
};
pub use crypto_batch::{BatchVerificationResult, BatchVerifier, ImpactProofData};
pub use genesis::{
    GenesisAccount, GenesisBlock, GenesisConfig, GenesisContract, GenesisError, GenesisValidator,
};
pub use impact_proof::{derive_device_secret, merkle_root_impact_proofs, BlockImpactProof};
pub use memtable::{MemTable, MemTableConfig, MemTableError, MemTableStats};
pub use merkle_patricia_trie::{MerklePatriciaTrie, TrieNode};
pub use p2p_network::{NetworkStats, P2PConfig, P2PError, P2PNetwork, PeerInfo};
pub use parallel_executor::{
    DependencySet, ExecutionResult as ParallelExecutionResult, ExecutorError, ParallelExecutor,
    ParallelTransaction,
};
pub use rpc_server::{ByeButChainRpcServer, RpcServerError, RpcServerState};
pub use state_db::{AccountState, BlockRecord, ContractStorage, StateDb, StateDbError};
pub use wasm_vm::{
    ContractState, ExecutionContext, ExecutionResult as WasmExecutionResult, WasmVmConfig,
    WasmVmError, WasmVmRuntime,
};
