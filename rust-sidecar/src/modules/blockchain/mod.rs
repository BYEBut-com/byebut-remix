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

pub mod abi_codec;
pub mod atomic_cross_chain_swaps;
pub mod block;
pub mod bridge_common;
pub mod bug_bounty;
pub mod carbon_credits;
pub mod carbon_marketplace;
pub mod consensus_engine;
pub mod crypto_batch;
pub mod dht_storage;
pub mod esg_onchain;
pub mod formal_verification;
pub mod genesis;
pub mod hsm_integration;
pub mod impact_dao;
pub mod impact_proof;
pub mod impact_tracker_integration;
pub mod impact_verification;
pub mod launch_config;
pub mod layer1_token_engine;
pub mod layer2_rollups;
pub mod mainnet_genesis;
pub mod memtable;
pub mod merkle_patricia_trie;
pub mod mpc_key_management;
pub mod p2p_network;
pub mod parallel_executor;
pub mod permissionless_validators;
pub mod pkcs11_hsm;
pub mod rpc_server;
pub mod solana_bridge;
pub mod solidity_compiler;
pub mod spv_verification;
pub mod staking_contract;
pub mod state_db;
pub mod svm_compatibility;
pub mod validator_onboarding;
pub mod wasm_vm;
pub mod zk_proving_system;

pub use abi_codec::{
    AbiCodec, AbiCodecError, AbiEvent, AbiType, AbiValue, DecodedEventLog, EventParam,
};
pub use atomic_cross_chain_swaps::{
    AtomicCrossChainSwaps, AtomicSwap, AtomicSwapConfig, AtomicSwapError, AtomicSwapStats,
    ClaimSwapResult, HtlcContract, InitiateSwapResult, RefundSwapResult, SwapStatus,
};
pub use block::{Block, BlockBuilder, BlockError, BlockHeader, CompactBlock};
pub use bridge_common::{
    BridgeBase, BridgeConfig, BridgeError, BridgeRateLimiter, BridgeResult, BridgeStats,
    BridgeTransaction, BridgeTxStatus, BridgeTxType, ChainId,
};
pub use bug_bounty::{
    BountyPayment, BugBountyConfig, BugBountyError, BugBountySystem, Severity,
    VulnerabilityCategory, VulnerabilityReport, VulnerabilityStats, VulnerabilityStatus,
    CRITICAL_BOUNTY, HIGH_BOUNTY, LOW_BOUNTY, MAX_YEARLY_BOUNTY, MEDIUM_BOUNTY,
};
pub use carbon_credits::{
    CarbonCredit, CarbonCreditsEngine, CarbonStandard, MarketplaceOrder, OrderType,
};
pub use carbon_marketplace::{
    CarbonMarketplace, MarketplaceError, MarketplaceOrder as MarketplaceOrderV2, OrderStatus,
    OrderType as MarketplaceOrderTypeV2, Trade,
};
pub use consensus_engine::{
    BlockProposal, ConsensusConfig, ConsensusError, ConsensusObserver, ImpactProof, ImpactScore,
    ImpactType, ProofOfImpactConsensus, Result, SybilCluster, ValidatorInfo,
};
pub use crypto_batch::{BatchVerificationResult, BatchVerifier, ImpactProofData};
pub use dht_storage::{Cid, DhtStorage, DhtStorageConfig, DhtStorageError, DhtStorageStats};
pub use esg_onchain::{ComplianceCheckResult, EsgOnchain, EsgOnchainError, EsgReport, MerkleProof};
pub use formal_verification::{
    ContractInvariant, FormalProperty, FormalVerificationError, FormalVerifier, FunctionType,
    TypeVerificationState, VerificationResult as FormalVerificationResult, WasmType,
};
pub use genesis::{
    GenesisAccount, GenesisBlock, GenesisConfig, GenesisContract, GenesisError, GenesisValidator,
};
pub use hsm_integration::{
    BackupResult, CryptoAlgorithm, EnclaveType, HsmClient, HsmConfig, HsmError, HsmKeyMetadata,
    HsmStats, HsmType, KeyGenerationResult, KeyPurpose, RecoveryResult, SecureEnclaveConfig,
    SecureEnclaveManager, SecurityLevel, SigningResult,
    VerificationResult as HsmVerificationResult,
};
pub use impact_dao::{DaoError, ImpactDao, Proposal, ProposalState, ProposalType, Vote};
pub use impact_proof::{derive_device_secret, merkle_root_impact_proofs, BlockImpactProof};
pub use impact_tracker_integration::ImpactTrackerIntegration;
pub use impact_verification::{
    AntiSybilResult, ImpactVerificationEngine, VerificationResult, VerifierReputation,
};
pub use launch_config::{
    BootstrapNode, BridgesConfig, ConsensusConfig as LaunchConsensusConfig, DeploymentChecklist,
    LaunchConfig, LaunchConfigBuilder, LaunchConfigError, MonitoringConfig,
    NetworkConfig as LaunchNetworkConfig, RpcConfig, SecurityConfig, CRITICAL_LATENCY_MS,
    MAINNET_BLOCK_TIMEOUT_MS, MAINNET_BLOCK_TIME_MS, MAINNET_EPOCH_DURATION, MAINNET_GAS_LIMIT,
    MAINNET_MAX_BLOCK_SIZE, MAINNET_MAX_PEERS, MAINNET_P2P_PORT, MAINNET_RPC_PORT,
    MAINNET_RPC_RATE_LIMIT, MAINNET_RPC_TIMEOUT_SECS, METRICS_INTERVAL_SECS,
    METRICS_RETENTION_HOURS, MINIMUM_UPTIME_PERCENTAGE,
};
pub use layer1_token_engine::{
    AccountL1, EsgMetadata, L1TokenEngine, L1TokenError, TxReceipt, TxStatus, TxType, BASE_GAS,
    MAX_SUPPLY, ONE_BYE,
};
pub use layer2_rollups::{
    BatchStatus, FraudProof, L2Transaction, Layer2Rollups, RollupBatch, RollupConfig, RollupError,
    RollupStats, RollupType, SubmitBatchResult, ValidityProof, VerifyFraudProofResult,
    VerifyValidityProofResult,
};
pub use mainnet_genesis::{
    MainnetAccountType, MainnetContractType, MainnetGenesisAccount, MainnetGenesisBlock,
    MainnetGenesisConfig, MainnetGenesisContract, MainnetGenesisError, MainnetGenesisValidator,
    MainnetTokenomics, MAINNET_BASE_POI_SCORE, MAINNET_CHAIN_ID, MAINNET_MIN_VALIDATOR_STAKE,
    MAINNET_TOTAL_SUPPLY,
};
pub use memtable::{MemTable, MemTableConfig, MemTableError, MemTableStats};
pub use merkle_patricia_trie::{MerklePatriciaTrie, TrieNode};
pub use mpc_key_management::{
    CryptoAlgorithm as MpcCryptoAlgorithm, DkgResult, KeyRotationResult, KeyShard, KeyStatus,
    MpcConfig, MpcError, MpcKeyManager, MpcKeyMetadata, MpcStats, ThresholdSigningResult,
};
pub use p2p_network::{NetworkStats, P2PError, P2PNetwork, PeerInfo};
pub use parallel_executor::{
    DependencySet, ExecutionResult as ParallelExecutionResult, ExecutorError, ParallelExecutor,
    ParallelTransaction,
};
pub use permissionless_validators::{
    PermissionlessValidator, PermissionlessValidatorConfig, PermissionlessValidatorStats,
    PermissionlessValidators, RegisterValidatorResult,
    SlashingEvent as PermissionlessSlashingEvent, SlashingResult,
    SlashingType as PermissionlessSlashingType, UnbondResult, ValidatorStake,
    ValidatorStatus as PermissionlessValidatorStatus,
};
pub use rpc_server::{
    configure_blockchain_rpc_routes, ByeButChainRpcServer, RpcServerError, RpcServerState,
};
pub use solana_bridge::{
    BurnResult as SolanaBurnResult, LockResult as SolanaLockResult, MintResult as SolanaMintResult,
    PdaAddress, SolanaBridge, SolanaBridgeConfig, UnlockResult as SolanaUnlockResult,
};
pub use solidity_compiler::{
    CompilationResult as SolidityCompilationResult, CompilerConfig, ContractAbi, ErrorAbi,
    EventAbi, EvmVersion, FunctionAbi, GasEstimationResult, ParamAbi, SolidityCompiler,
    SolidityCompilerError, SolidityVersion,
};
pub use spv_verification::{
    BlockHeader as SpvBlockHeader, MerkleProof as SpvMerkleProof, SpvCacheStats, SpvConfig,
    SpvError, SpvVerificationResult, SpvVerifier,
};
pub use staking_contract::{
    StakePosition, StakeState, StakingConfig, StakingContract, StakingError,
};
pub use state_db::{
    AccountState, BlockRecord, ContractStorage, EsgReportData, StateDb, StateDbError,
};
pub use svm_compatibility::{
    ExecutionResult, SimulationResult, SvmAccount, SvmCompatibilityLayer, SvmConfig, SvmError,
    SvmInstruction, SvmMessage, SvmMessageHeader, SvmStats, SvmTransaction,
};
pub use validator_onboarding::{
    SlashingEvent, SlashingType, ValidatorInfo as OnboardingValidatorInfo, ValidatorOnboarding,
    ValidatorOnboardingConfig, ValidatorOnboardingError, ValidatorRegistrationRequest,
    ValidatorStatus, MAX_ACTIVE_VALIDATORS, MIN_IMPACT_SCORE, MIN_UPTIME_PERCENTAGE,
    MIN_VALIDATOR_STAKE, UPTIME_TEST_PERIOD_DAYS,
};
pub use wasm_vm::{
    ContractState, ExecutionContext, ExecutionResult as WasmExecutionResult, WasmVmConfig,
    WasmVmError, WasmVmRuntime,
};
pub use zk_proving_system::{
    Curve, ProofGenerationResult, ProofVerificationResult, StateTransition, ZkCircuit, ZkConfig,
    ZkError, ZkProof, ZkProvingSystem, ZkStats, ZkSystem,
};
