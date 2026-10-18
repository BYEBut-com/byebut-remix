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
pub mod parallel_executor;
pub mod p2p_network;
pub mod rpc_server;
pub mod state_db;
pub mod wasm_vm;

pub use block::{Block, BlockHeader, CompactBlock, BlockError, BlockBuilder};
pub use consensus_engine::{
    BlockProposal, ConsensusConfig, ConsensusError, ConsensusObserver, ImpactProof, ImpactScore,
    ImpactType, ProofOfImpactConsensus, SybilCluster, ValidatorInfo, Result,
};
pub use crypto_batch::{BatchVerifier, BatchVerificationResult, ImpactProofData};
pub use genesis::{GenesisBlock, GenesisConfig, GenesisError, GenesisValidator, GenesisAccount, GenesisContract};
pub use impact_proof::{BlockImpactProof, derive_device_secret, merkle_root_impact_proofs};
pub use memtable::{MemTable, MemTableConfig, MemTableStats, MemTableError};
pub use merkle_patricia_trie::{MerklePatriciaTrie, TrieNode};
pub use parallel_executor::{ParallelExecutor, ParallelTransaction, DependencySet, ExecutionResult as ParallelExecutionResult, ExecutorError};
pub use p2p_network::{P2PNetwork, P2PConfig, PeerInfo, P2PError, NetworkStats};
pub use rpc_server::{ByeButChainRpcServer, RpcServerState, RpcServerError};
pub use state_db::{StateDb, StateDbError, BlockRecord, AccountState, ContractStorage};
pub use wasm_vm::{WasmVmRuntime, WasmVmConfig, ExecutionContext, ContractState, ExecutionResult as WasmExecutionResult, WasmVmError};
