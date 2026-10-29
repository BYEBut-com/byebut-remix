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
pub mod esg_onchain;
pub mod genesis;
pub mod mainnet_genesis;
pub mod validator_onboarding;
pub mod launch_config;
pub mod bug_bounty;
pub mod impact_proof;
pub mod impact_tracker_integration;
pub mod impact_verification;
pub mod memtable;
pub mod merkle_patricia_trie;
pub mod p2p_network;
pub mod parallel_executor;
pub mod rpc_server;
pub mod state_db;
pub mod wasm_vm;
pub mod wasm_compiler;
pub mod carbon_credits;
pub mod carbon_marketplace;
pub mod impact_dao;
pub mod staking_contract;
pub mod contract_deployment;
pub mod layer1_token_engine;
pub mod bridge_common;
pub mod eth_bridge;
pub mod polygon_bridge;
pub mod solana_bridge;
pub mod atomic_cross_chain_swaps;
pub mod spv_verification;
pub mod layer2_rollups;
pub mod permissionless_validators;
pub mod dht_storage;
pub mod sharding;
pub mod formal_verification;
pub mod hsm_integration;
pub mod mpc_key_management;
pub mod zk_proving_system;
pub mod solidity_compiler;
pub mod svm_compatibility;
pub mod abi_codec;
pub mod benchmark_suite;
pub mod stress_test;
pub mod profiler;

pub use block::{Block, BlockBuilder, BlockError, BlockHeader, CompactBlock};
pub use consensus_engine::{
    BlockProposal, ConsensusConfig, ConsensusError, ConsensusObserver, ImpactProof, ImpactScore,
    ImpactType, ProofOfImpactConsensus, Result, SybilCluster, ValidatorInfo,
};
pub use crypto_batch::{BatchVerificationResult, BatchVerifier, ImpactProofData};
pub use esg_onchain::{
    ComplianceCheckResult, EsgOnchain, EsgOnchainError, EsgReport, MerkleProof,
};
pub use genesis::{
    GenesisAccount, GenesisBlock, GenesisConfig, GenesisContract, GenesisError, GenesisValidator,
};
pub use mainnet_genesis::{
    MainnetGenesisBlock, MainnetGenesisConfig, MainnetGenesisContract, MainnetGenesisError,
    MainnetGenesisValidator, MainnetAccountType, MainnetContractType, MainnetTokenomics,
    MainnetGenesisAccount, MAINNET_CHAIN_ID, MAINNET_TOTAL_SUPPLY, MAINNET_MIN_VALIDATOR_STAKE,
    MAINNET_BASE_POI_SCORE,
};
pub use validator_onboarding::{
    ValidatorOnboarding, ValidatorOnboardingConfig, ValidatorInfo as OnboardingValidatorInfo, ValidatorStatus,
    ValidatorRegistrationRequest, SlashingEvent, SlashingType, ValidatorOnboardingError,
    MIN_VALIDATOR_STAKE, MIN_IMPACT_SCORE, MIN_UPTIME_PERCENTAGE, UPTIME_TEST_PERIOD_DAYS,
    MAX_ACTIVE_VALIDATORS,
};
pub use launch_config::{
    LaunchConfig, LaunchConfigBuilder, DeploymentChecklist, LaunchConfigError,
    NetworkConfig as LaunchNetworkConfig, BootstrapNode, RpcConfig, ConsensusConfig as LaunchConsensusConfig, MonitoringConfig,
    SecurityConfig, BridgesConfig,
    MAINNET_BLOCK_TIME_MS, MAINNET_GAS_LIMIT, MAINNET_MAX_BLOCK_SIZE, MAINNET_EPOCH_DURATION,
    MAINNET_MAX_PEERS, MAINNET_BLOCK_TIMEOUT_MS, MAINNET_RPC_PORT, MAINNET_P2P_PORT,
    MAINNET_RPC_RATE_LIMIT, MAINNET_RPC_TIMEOUT_SECS, METRICS_INTERVAL_SECS,
    METRICS_RETENTION_HOURS, CRITICAL_LATENCY_MS, MINIMUM_UPTIME_PERCENTAGE,
};
pub use bug_bounty::{
    BugBountySystem, BugBountyConfig, VulnerabilityReport, VulnerabilityStatus, Severity,
    VulnerabilityCategory, BountyPayment, VulnerabilityStats, BugBountyError,
    CRITICAL_BOUNTY, HIGH_BOUNTY, MEDIUM_BOUNTY, LOW_BOUNTY, MAX_YEARLY_BOUNTY,
};
pub use impact_proof::{derive_device_secret, merkle_root_impact_proofs, BlockImpactProof};
pub use impact_tracker_integration::ImpactTrackerIntegration;
pub use impact_verification::{
    ImpactVerificationEngine, VerificationResult, VerifierReputation, AntiSybilResult,
};
pub use memtable::{MemTable, MemTableConfig, MemTableError, MemTableStats};
pub use merkle_patricia_trie::{MerklePatriciaTrie, TrieNode};
pub use p2p_network::{NetworkStats, P2PError, P2PNetwork, PeerInfo};
pub use parallel_executor::{
    DependencySet, ExecutionResult as ParallelExecutionResult, ExecutorError, ParallelExecutor,
    ParallelTransaction,
};
pub use rpc_server::{ByeButChainRpcServer, RpcServerError, RpcServerState, configure_blockchain_rpc_routes};
pub use state_db::{AccountState, BlockRecord, ContractStorage, EsgReportData, StateDb, StateDbError};
pub use wasm_vm::{
    ContractState, ExecutionContext, ExecutionResult as WasmExecutionResult, WasmVmConfig,
    WasmVmError, WasmVmRuntime,
};
pub use wasm_compiler::{
    CompilationResult, WasmCompiler, WasmCompilerConfig, WasmCompilerError,
};
pub use carbon_credits::{CarbonCredit, CarbonStandard, CarbonCreditsEngine, MarketplaceOrder, OrderType};
pub use carbon_marketplace::{
    CarbonMarketplace, MarketplaceOrder as MarketplaceOrderV2, OrderType as MarketplaceOrderTypeV2,
    OrderStatus, Trade, MarketplaceError,
};
pub use impact_dao::{
    ImpactDao, Proposal, ProposalType, ProposalState, Vote, DaoError,
};
pub use staking_contract::{
    StakingContract, StakePosition, StakeState, StakingConfig, StakingError,
};
pub use contract_deployment::{
    ContractDeploymentApi, ContractMetadata, ContractType, ContractState as DeploymentContractState,
    DeployRequest, DeployResult, DeploymentError,
};
pub use layer1_token_engine::{
    AccountL1, EsgMetadata, L1TokenEngine, L1TokenError, TxReceipt, TxStatus, TxType,
    BASE_GAS, ONE_BYE, MAX_SUPPLY,
};
pub use bridge_common::{
    ChainId, BridgeTransaction, BridgeTxStatus, BridgeTxType, BridgeConfig, BridgeStats,
    BridgeError, BridgeResult, BridgeRateLimiter, BridgeBase,
};
pub use eth_bridge::{
    EthBridge, EthBridgeConfig, LockResult as EthLockResult, MintResult as EthMintResult,
    UnlockResult as EthUnlockResult, BurnResult as EthBurnResult,
};
pub use polygon_bridge::{
    PolygonBridge, PolygonBridgeConfig, LockResult as PolygonLockResult,
    MintResult as PolygonMintResult, UnlockResult as PolygonUnlockResult,
    BurnResult as PolygonBurnResult,
};
pub use solana_bridge::{
    SolanaBridge, SolanaBridgeConfig, PdaAddress, LockResult as SolanaLockResult,
    MintResult as SolanaMintResult, UnlockResult as SolanaUnlockResult,
    BurnResult as SolanaBurnResult,
};
pub use atomic_cross_chain_swaps::{
    AtomicCrossChainSwaps, AtomicSwapConfig, AtomicSwap, HtlcContract, SwapStatus,
    InitiateSwapResult, ClaimSwapResult, RefundSwapResult, AtomicSwapStats,
    AtomicSwapError,
};
pub use spv_verification::{
    SpvVerifier, SpvConfig, BlockHeader as SpvBlockHeader, MerkleProof as SpvMerkleProof, SpvVerificationResult,
    SpvCacheStats, SpvError,
};
pub use layer2_rollups::{
    Layer2Rollups, RollupConfig, RollupType, BatchStatus, RollupBatch,
    L2Transaction, FraudProof, ValidityProof, SubmitBatchResult,
    VerifyFraudProofResult, VerifyValidityProofResult, RollupStats,
    RollupError,
};
pub use permissionless_validators::{
    PermissionlessValidators, PermissionlessValidatorConfig, PermissionlessValidator,
    ValidatorStatus as PermissionlessValidatorStatus, ValidatorStake, SlashingType as PermissionlessSlashingType, SlashingEvent as PermissionlessSlashingEvent,
    RegisterValidatorResult, UnbondResult, SlashingResult,
    PermissionlessValidatorStats,
};
pub use dht_storage::{
    DhtStorage, DhtStorageConfig, Cid, DhtStorageError, DhtStorageStats,
};
pub use sharding::{
    ShardingEngine, ShardingConfig, ShardInfo, ShardStatus, ShardingError, ShardingStats,
};
pub use formal_verification::{
    FormalVerifier, FormalVerificationError, VerificationResult as FormalVerificationResult, FormalProperty,
    ContractInvariant, WasmType, FunctionType, TypeVerificationState,
};
pub use hsm_integration::{
    HsmClient, HsmError, HsmConfig, HsmKeyMetadata, CryptoAlgorithm, HsmType,
    KeyPurpose, SecurityLevel, KeyGenerationResult, SigningResult, VerificationResult as HsmVerificationResult,
    BackupResult, RecoveryResult, HsmStats, SecureEnclaveManager, SecureEnclaveConfig, EnclaveType,
};
pub use mpc_key_management::{
    MpcKeyManager, MpcError, MpcConfig, KeyShard, MpcKeyMetadata, CryptoAlgorithm as MpcCryptoAlgorithm,
    KeyStatus, DkgResult, ThresholdSigningResult, KeyRotationResult, MpcStats,
};
pub use zk_proving_system::{
    ZkProvingSystem, ZkError, ZkConfig, ZkSystem, Curve, ZkProof, ZkCircuit,
    ProofGenerationResult, ProofVerificationResult, StateTransition, ZkStats,
};
pub use solidity_compiler::{
    SolidityCompiler, SolidityCompilerError, CompilerConfig, SolidityVersion, EvmVersion,
    ContractAbi, FunctionAbi, ParamAbi, EventAbi, ErrorAbi, CompilationResult as SolidityCompilationResult,
    GasEstimationResult,
};
pub use svm_compatibility::{
    SvmCompatibilityLayer, SvmError, SvmConfig, SvmAccount, SvmTransaction, SvmMessage,
    SvmMessageHeader, SvmInstruction, ExecutionResult, SimulationResult, SvmStats,
};
pub use abi_codec::{
    AbiCodec, AbiCodecError, AbiType, AbiValue, AbiEvent, EventParam, DecodedEventLog,
};
pub use benchmark_suite::{
    BenchmarkSuite, BenchmarkError, BenchmarkConfig, BenchmarkResult, BenchmarkMetrics,
};
pub use stress_test::{
    StressTestSuite, StressTestError, StressTestConfig, StressTestResult,
};
pub use profiler::{
    Profiler, ProfilerError, ProfilerConfig, ProfilingResult, CpuMetrics, MemoryMetrics,
    IoMetrics, NetworkLatencyMetrics, Hotspot,
};
